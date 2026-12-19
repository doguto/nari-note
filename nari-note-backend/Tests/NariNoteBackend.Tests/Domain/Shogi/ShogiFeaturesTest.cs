using NariNoteBackend.Domain.Shogi;

namespace NariNoteBackend.Tests.Domain.Shogi;

public class ShogiFeaturesTest
{
    const string Koshikake = "ln5nl/1r2gkg2/p1psp1spp/3p1pp2/1p5P1/2P1SPP2/PPSPP1N1P/2G4R1/LN2KG2L b Bb 27";
    const string KoshikakeNineFile = "ln5nl/1r2gkg2/2psp1spp/p2p1pp2/1p5P1/P1P1SPP2/1PSPP1N1P/2G4R1/LN2KG2L b Bb 31";
    const string KoshikakeSenteNine = "ln5nl/1r2gkg2/p1psp1spp/3p1pp2/1p5P1/P1P1SPP2/1PSPP1N1P/2G4R1/LN2KG2L b Bb 29";

    [Fact]
    public void 端歩だけの違いは端歩の状態を条件の候補にする()
    {
        var suggestions = ShogiFeatures.ConditionSuggestions(
            ShogiBoard.FromSfen(KoshikakeNineFile),
            [ShogiBoard.FromSfen(Koshikake)]
        );

        Assert.Equal("9筋を突き合っている", suggestions[0]);
        Assert.Contains("△歩が９四、▲歩が９六", suggestions);
    }

    [Fact]
    public void 片方だけ突いた端歩は突いた側を条件にする()
    {
        var suggestions = ShogiFeatures.ConditionSuggestions(
            ShogiBoard.FromSfen(KoshikakeSenteNine),
            [ShogiBoard.FromSfen(Koshikake), ShogiBoard.FromSfen(KoshikakeNineFile)]
        );

        Assert.Equal("9筋を▲だけ突いている", suggestions[0]);
    }

    [Fact]
    public void 同じ局面や離れすぎた局面からは条件を作らない()
    {
        var suggestions = ShogiFeatures.ConditionSuggestions(
            ShogiBoard.FromSfen(Koshikake),
            [ShogiBoard.FromSfen(Koshikake), ShogiBoard.FromSfen(ShogiBoard.Hirate)]
        );

        Assert.Empty(suggestions);
    }
}
