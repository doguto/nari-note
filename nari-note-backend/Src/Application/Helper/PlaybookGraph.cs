using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Shogi;

namespace NariNoteBackend.Application.Helper;

// 読み込んだ定跡の局面と遷移を SFEN と指し手で引けるようにしたもの。局面・遷移・ノードの追加と削除はここで行い、Repository にも反映する。
// ノードでない局面は入る遷移も出る遷移も 1 本以下に保つので、ノードから次のノードまでの遷移の並びがグラフの辺 1 本になる
public class PlaybookGraph
{
    readonly Playbook playbook;
    readonly IPlaybookRepository repository;
    readonly Dictionary<string, PlaybookBoard> boardsBySfen;
    readonly Dictionary<PlaybookBoard, List<PlaybookBoardTransition>> outgoing = new();
    readonly Dictionary<PlaybookBoard, List<PlaybookBoardTransition>> incoming = new();

    public PlaybookGraph(Playbook playbook, IPlaybookRepository repository)
    {
        this.playbook = playbook;
        this.repository = repository;
        this.boardsBySfen = playbook.Boards.ToDictionary(b => b.Sfen);
        foreach (var transition in playbook.Transitions.OrderBy(t => t.Id.Value))
        {
            ListOf(this.outgoing, transition.FromBoard).Add(transition);
            ListOf(this.incoming, transition.ToBoard).Add(transition);
        }
    }

    public PlaybookBoard Root => this.boardsBySfen[this.playbook.RootSfen];

    public PlaybookBoard FindForceBoard(string sfen)
    {
        return this.boardsBySfen.GetValueOrDefault(sfen) ?? throw new KeyNotFoundException("この定跡に無い局面です");
    }

    public IReadOnlyList<PlaybookBoardTransition> Outgoing(PlaybookBoard board) =>
        this.outgoing.TryGetValue(board, out var list) ? list : [];

    public IReadOnlyList<PlaybookBoardTransition> Incoming(PlaybookBoard board) =>
        this.incoming.TryGetValue(board, out var list) ? list : [];

    public bool IsJunction(PlaybookBoard board) => this.Incoming(board).Count > 1 || this.Outgoing(board).Count > 1;

    // 開始局面からの手順を足す。指せない手が含まれていれば何も足さない。分岐点・合流点になった局面はノードにする
    public void AddLine(IReadOnlyList<string> usis)
    {
        var moves = usis.Select(ShogiMove.Parse).ToList();

        // 既にある遷移は足したときに確かめてあるので、辿れるところまでは確かめ直さない
        var known = this.Root;
        var depth = 0;
        while (depth < moves.Count && this.Outgoing(known).FirstOrDefault(t => t.Usi == moves[depth].ToUsi()) is { } next)
        {
            known = next.ToBoard;
            depth++;
        }

        var shogi = ShogiBoard.FromSfen(known.Sfen);
        var played = new List<(string Usi, string To)>();
        for (var i = depth; i < moves.Count; i++)
        {
            if (!shogi.IsLegal(moves[i])) throw new ArgumentException($"この局面では指せない手です: {usis[i]}");
            shogi = shogi.Apply(moves[i]);
            played.Add((moves[i].ToUsi(), shogi.ToSfen()));
        }

        var touched = new List<PlaybookBoard> { this.Root };
        var from = known;
        foreach (var (usi, toSfen) in played)
        {
            var existing = this.Outgoing(from).FirstOrDefault(t => t.Usi == usi);
            if (existing != null)
            {
                from = existing.ToBoard;
                continue;
            }

            var to = this.boardsBySfen.GetValueOrDefault(toSfen) ?? this.AddBoard(toSfen);
            var transition = new PlaybookBoardTransition { Playbook = this.playbook, FromBoard = from, ToBoard = to, Usi = usi };
            this.playbook.Transitions.Add(transition);
            ListOf(this.outgoing, from).Add(transition);
            ListOf(this.incoming, to).Add(transition);
            this.repository.AddTransition(transition);
            touched.Add(from);
            touched.Add(to);
            from = to;
        }

        foreach (var board in touched.Where(this.IsJunction))
        {
            this.EnsureNode(board);
        }
    }

    // ノードから出る遷移を辺の 1 本目として外し、開始局面から辿れなくなった局面・遷移・ノードを消す
    public void RemoveEdge(PlaybookBoardTransition first)
    {
        this.DetachTransition(first);
        this.Prune();
    }

    // ノードに入る辺を、それぞれ出発のノードまで遡って丸ごと外す
    public void RemoveEdgesInto(PlaybookNode node)
    {
        var firsts = node.Boards
            .SelectMany(this.Incoming)
            .Select(this.FirstOfEdge)
            .Distinct()
            .ToList();
        foreach (var first in firsts)
        {
            this.DetachTransition(first);
        }
        this.Prune();
    }

    // 局面が載っている辺の 1 本目。ノードの局面なら、その局面に入る遷移から遡る
    public PlaybookBoardTransition FirstOfEdge(PlaybookBoardTransition transition)
    {
        var current = transition;
        while (current.FromBoard.Node == null)
        {
            current = this.Incoming(current.FromBoard).Single();
        }
        return current;
    }

    public PlaybookNode EnsureNode(PlaybookBoard board)
    {
        if (board.Node != null) return board.Node;

        var node = new PlaybookNode { Playbook = this.playbook };
        node.Boards.Add(board);
        board.Node = node;
        this.playbook.Nodes.Add(node);
        this.repository.AddNode(node);
        return node;
    }

    // 開始局面・分岐点・合流点のノードを解除すると、ノードでない局面の遷移が 1 本以下という前提が崩れる
    public bool CanUnlink(PlaybookNode node)
    {
        return node.Boards.All(b => b.Sfen != this.playbook.RootSfen && !this.IsJunction(b));
    }

    public void Unlink(PlaybookNode node)
    {
        if (!this.CanUnlink(node)) throw new InvalidOperationException("開始局面・分岐点・合流点のノードは解除できません");

        foreach (var board in node.Boards.ToList())
        {
            board.Node = null;
            board.NodeId = null;
            board.IsFlipped = false;
            foreach (var transition in this.Outgoing(board)) transition.Condition = "";
        }
        node.Boards.Clear();
        this.playbook.Nodes.Remove(node);
        this.repository.RemoveNode(node);
    }

    // board の局面をノードごと target のノードに加える。flipped なら、board の局面を反転すると target の局面に似ている。
    // 向きは target のノードのものを保ち、加わる側の局面だけ向きを付け直す
    public void Merge(PlaybookBoard target, PlaybookBoard board, bool flipped = false)
    {
        var keep = this.EnsureNode(target);
        var drop = this.EnsureNode(board);
        if (keep == drop) return;
        var toggle = board.IsFlipped ^ target.IsFlipped ^ flipped;

        var memo = string.Join("\n", new[] { keep.Memo, drop.Memo }.Where(m => m.Length > 0));
        if (memo.Length > PlaybookNode.MemoMaxLength) throw new ArgumentException("まとめると研究メモが2000文字を超えます。先にメモを短くしてください");

        foreach (var b in drop.Boards.ToList())
        {
            b.Node = keep;
            b.IsFlipped ^= toggle;
            keep.Boards.Add(b);
        }
        drop.Boards.Clear();
        keep.Memo = memo;
        if (keep.Name.Length == 0) keep.Name = drop.Name;
        if (keep.Size == PlaybookNodeSize.Small) keep.Size = drop.Size;
        this.playbook.Nodes.Remove(drop);
        this.repository.RemoveNode(drop);
    }

    // まとめたノードから局面を外し、別のノードにする
    public void Split(PlaybookBoard board)
    {
        var node = board.Node;
        if (node == null || node.Boards.Count <= 1) throw new InvalidOperationException("この局面だけのノードは分けられません");

        node.Boards.Remove(board);
        board.Node = null;
        board.NodeId = null;
        board.IsFlipped = false;
        ResetOrientation(node);
        this.EnsureNode(board);
    }

    // 反転していない局面が無くなったら、残った局面の向きを基準にし直す
    static void ResetOrientation(PlaybookNode node)
    {
        if (node.Boards.Count == 0 || node.Boards.Any(b => !b.IsFlipped)) return;
        foreach (var b in node.Boards) b.IsFlipped = false;
    }

    PlaybookBoard AddBoard(string sfen)
    {
        var board = new PlaybookBoard { Playbook = this.playbook, Sfen = sfen };
        this.playbook.Boards.Add(board);
        this.boardsBySfen[sfen] = board;
        this.repository.AddBoard(board);
        return board;
    }

    void DetachTransition(PlaybookBoardTransition transition)
    {
        ListOf(this.outgoing, transition.FromBoard).Remove(transition);
        ListOf(this.incoming, transition.ToBoard).Remove(transition);
        this.playbook.Transitions.Remove(transition);
        this.repository.RemoveTransition(transition);
    }

    void Prune()
    {
        var reachable = this.Reachable();
        foreach (var orphan in this.playbook.Transitions.Where(t => !reachable.Contains(t.FromBoard)).ToList())
        {
            this.DetachTransition(orphan);
        }
        foreach (var board in this.playbook.Boards.Where(b => !reachable.Contains(b)).ToList())
        {
            this.playbook.Boards.Remove(board);
            this.boardsBySfen.Remove(board.Sfen);
            this.repository.RemoveBoard(board);
            if (board.Node is not { } node) continue;

            node.Boards.Remove(board);
            board.Node = null;
            board.NodeId = null;
            board.IsFlipped = false;
            ResetOrientation(node);
            if (node.Boards.Count > 0) continue;
            this.playbook.Nodes.Remove(node);
            this.repository.RemoveNode(node);
        }
    }

    HashSet<PlaybookBoard> Reachable()
    {
        var seen = new HashSet<PlaybookBoard> { this.Root };
        var queue = new Queue<PlaybookBoard>(seen);
        while (queue.TryDequeue(out var board))
        {
            foreach (var transition in this.Outgoing(board))
            {
                if (seen.Add(transition.ToBoard)) queue.Enqueue(transition.ToBoard);
            }
        }
        return seen;
    }

    static List<PlaybookBoardTransition> ListOf(Dictionary<PlaybookBoard, List<PlaybookBoardTransition>> map, PlaybookBoard board)
    {
        if (!map.TryGetValue(board, out var list))
        {
            list = new List<PlaybookBoardTransition>();
            map[board] = list;
        }
        return list;
    }
}
