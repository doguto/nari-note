using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Exception;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Tests.Support;
using NariNoteBackend.Tests.Support.Builder;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class UpdatePlaybookServiceTest
{
    [Fact]
    public async Task 持ち主だけが名前を変えられ前後の空白は除く()
    {
        var repository = Substitute.For<IPlaybookRepository>();
        var owner = new UserBuilder().Build();
        var playbook = new PlaybookBuilder(owner).Build();
        repository.FindForceByIdAsync(playbook.Id).Returns(playbook);
        var service = new UpdatePlaybookService(repository, new TestTimeProvider());

        await Assert.ThrowsAsync<ForbiddenException>(() => service.ExecuteAsync(new UserBuilder().Build().Id, new UpdatePlaybookRequest { Id = playbook.Id, Name = "乗っ取り" }));
        await service.ExecuteAsync(owner.Id, new UpdatePlaybookRequest { Id = playbook.Id, Name = " 角換わり腰掛け銀 " });

        Assert.Equal("角換わり腰掛け銀", playbook.Name);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, playbook.UpdatedAt);
        await repository.Received(1).UpdateAsync(playbook);
    }

    [Fact]
    public async Task 空白だけの名前には変えられない()
    {
        var repository = Substitute.For<IPlaybookRepository>();
        var service = new UpdatePlaybookService(repository, new TestTimeProvider());

        await Assert.ThrowsAsync<ArgumentException>(() => service.ExecuteAsync(new UserBuilder().Build().Id, new UpdatePlaybookRequest { Name = "  " }));

        await repository.DidNotReceive().UpdateAsync(Arg.Any<Playbook>());
    }
}
