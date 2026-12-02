using NariNoteBackend.Domain.Shogi;
using NariNoteBackend.Tests.Support.Builder;

namespace NariNoteBackend.Tests.Domain.Shogi;

public class ShogiSimilarityTest
{
    static ShogiBoard At(params string[] usis) => ShogiBoard.FromSfen(PlaybookBuilder.Play(ShogiBoard.Hirate, usis));

    [Fact]
    public void 先手番の形と1手遅れの後手番の形は反転すると似ている()
    {
        // ▲７六歩▲６六歩の先手番と、△３四歩△４四歩の後手番。後手番のほうは相手の飛車先の歩が 1 つ伸びている
        var sente = At("7g7f", "3c3d", "6g6f");
        var gote = At("2g2f", "3c3d", "7g7f", "4c4d");

        Assert.Equal((1, true), ShogiSimilarity.Compare(sente, gote));
    }

    [Fact]
    public void そのままの向きで似ていれば反転しない()
    {
        var a = At("7g7f", "3c3d", "2g2f");
        var b = At("9g9f", "9c9d", "7g7f", "3c3d", "2g2f");

        Assert.Equal((2, false), ShogiSimilarity.Compare(a, b));
    }

    [Fact]
    public void どちらの向きでも似ていなければ候補にしない()
    {
        Assert.Null(ShogiSimilarity.Compare(At("7g7f", "3c3d", "8h2b+", "3a2b"), At("2g2f", "8c8d")));
    }
}
