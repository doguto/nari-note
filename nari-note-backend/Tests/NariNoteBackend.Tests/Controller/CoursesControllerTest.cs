using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Tests.Support;
using NariNoteBackend.Tests.Support.Builder;
using NariNoteBackend.Tests.Support.Integration;

namespace NariNoteBackend.Tests.Controller;

public class CoursesControllerTest : IntegrationTestBase
{
    static readonly DateTime Now = TestTimeProvider.DefaultUtcNow;

    public CoursesControllerTest(NariNoteApiFactory factory) : base(factory)
    {
    }

    #region GET /api/courses

    [Fact]
    public async Task 講座一覧は公開中の講座だけを新しい順に返す()
    {
        var owner = new UserBuilder().WithName("owner").Build();
        var liker = new UserBuilder().Build();
        var newCourse = new CourseBuilder(owner).WithName("新しい講座").CreatedAt(Now.AddDays(-1)).Build();
        await SeedAsync(
            owner,
            liker,
            newCourse,
            new CourseBuilder(owner).WithName("古い講座").CreatedAt(Now.AddDays(-3)).Build(),
            new CourseBuilder(owner).WithName("下書きの講座").Draft().Build(),
            new CourseBuilder(owner).WithName("予約公開の講座").PublishedAt(Now.AddDays(1)).Build(),
            new ArticleBuilder(owner).WithTitle("公開記事").InCourse(newCourse, 1).Build(),
            new ArticleBuilder(owner).WithTitle("下書き記事").InCourse(newCourse, 2).Draft().Build(),
            TestEntity.CourseLike(liker, newCourse)
        );

        var response = await CreateClient().GetAsync("/api/courses");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync<GetCoursesResponse>(response);
        Assert.Equal(["新しい講座", "古い講座"], body.Courses.Select(c => c.Name));
        var course = body.Courses[0];
        Assert.Equal("owner", course.UserName);
        Assert.Equal(1, course.LikeCount);
        // 未公開の記事は含めない
        Assert.Equal(["公開記事"], course.ArticleNames);
    }

    [Fact]
    public async Task 講座一覧はlimitとoffsetでページングできる()
    {
        var owner = new UserBuilder().Build();
        await SeedAsync(
            owner,
            new CourseBuilder(owner).WithName("1番目").CreatedAt(Now.AddDays(-1)).Build(),
            new CourseBuilder(owner).WithName("2番目").CreatedAt(Now.AddDays(-2)).Build(),
            new CourseBuilder(owner).WithName("3番目").CreatedAt(Now.AddDays(-3)).Build()
        );

        var response = await CreateClient().GetAsync("/api/courses?limit=1&offset=1");

        var body = await ReadAsync<GetCoursesResponse>(response);
        Assert.Equal(["2番目"], body.Courses.Select(c => c.Name));
    }

    [Fact]
    public async Task 講座一覧は作成日時が同じ講座もページ送りで重複も欠落もしない()
    {
        var owner = new UserBuilder().Build();
        var courses = Enumerable.Range(1, 3)
                                .Select(i => new CourseBuilder(owner).WithName($"講座{i}").CreatedAt(Now.AddDays(-1)).Build())
                                .ToArray();
        await SeedAsync([owner, .. courses]);

        var names = new List<string>();
        for (var offset = 0; offset < courses.Length; offset++)
        {
            var body = await ReadAsync<GetCoursesResponse>(
                await CreateClient().GetAsync($"/api/courses?limit=1&offset={offset}")
            );
            names.AddRange(body.Courses.Select(c => c.Name));
        }

        Assert.Equal(["講座1", "講座2", "講座3"], names.Order());
    }

    [Fact]
    public async Task 講座一覧は作者の情報と講座内の順に並んだ公開中の記事を返す()
    {
        var owner = new UserBuilder().WithName("owner").WithProfileImage("https://images.test/owner").Build();
        var liker = new UserBuilder().Build();
        var course = new CourseBuilder(owner).PublishedAt(Now.AddDays(-2)).LikedBy(liker).Build();
        var second = new ArticleBuilder(owner).WithTitle("第2回").InCourse(course, 2).Build();
        var first = new ArticleBuilder(owner).WithTitle("第1回").InCourse(course, 1).Build();
        await SeedAsync(
            owner,
            liker,
            course,
            second,
            first,
            new ArticleBuilder(owner).WithTitle("予約記事").InCourse(course, 3).PublishedAt(Now.AddDays(1)).Build()
        );

        var response = await CreateClient().GetAsync("/api/courses");

        var body = await ReadAsync<GetCoursesResponse>(response);
        var dto = Assert.Single(body.Courses);
        Assert.Equal(course.Id, dto.Id);
        Assert.Equal(owner.Id, dto.UserId);
        Assert.Equal("owner", dto.UserName);
        Assert.Equal("https://images.test/owner", dto.UserIconImageUrl);
        Assert.Equal([first.Id, second.Id], dto.ArticleIds);
        Assert.Equal(["第1回", "第2回"], dto.ArticleNames);
        Assert.Equal(1, dto.LikeCount);
        Assert.True(dto.IsPublished);
        Assert.Equal(Now.AddDays(-2), dto.PublishedAt);
    }

    #endregion

    #region GET /api/courses/search

    [Fact]
    public async Task 講座名か記事タイトルにキーワードを含む公開中の講座を検索できる()
    {
        var owner = new UserBuilder().Build();
        var matchedByArticle = new CourseBuilder(owner).WithName("序盤講座").CreatedAt(Now.AddDays(-2)).Build();
        await SeedAsync(
            owner,
            matchedByArticle,
            new CourseBuilder(owner).WithName("四間飛車講座").CreatedAt(Now.AddDays(-1)).Build(),
            new CourseBuilder(owner).WithName("居飛車講座").Build(),
            new CourseBuilder(owner).WithName("四間飛車の下書き講座").Draft().Build(),
            new ArticleBuilder(owner).WithTitle("四間飛車の組み方").InCourse(matchedByArticle, 1).Build()
        );

        var response = await CreateClient().GetAsync($"/api/courses/search?keyword={Uri.EscapeDataString("四間飛車")}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync<SearchCoursesResponse>(response);
        Assert.Equal(["四間飛車講座", "序盤講座"], body.Courses.Select(c => c.Name));
    }

    [Fact]
    public async Task 公開中の記事本文にキーワードを含む講座を検索できる()
    {
        var owner = new UserBuilder().Build();
        var matched = new CourseBuilder(owner).WithName("序盤講座").Build();
        var unmatched = new CourseBuilder(owner).WithName("中盤講座").Build();
        await SeedAsync(
            owner,
            matched,
            unmatched,
            new ArticleBuilder(owner).WithTitle("第1回").WithBody("四間飛車を例に解説").InCourse(matched, 1).Build(),
            new ArticleBuilder(owner).WithTitle("第1回").WithBody("四間飛車の下書き").Draft().InCourse(unmatched, 1).Build()
        );

        var response = await CreateClient().GetAsync($"/api/courses/search?keyword={Uri.EscapeDataString("四間飛車")}");

        var body = await ReadAsync<SearchCoursesResponse>(response);
        Assert.Equal(["序盤講座"], body.Courses.Select(c => c.Name));
    }

    [Fact]
    public async Task 講座検索は件数と位置を指定してページ送りでき総件数を返す()
    {
        var owner = new UserBuilder().Build();
        await SeedAsync(
            owner,
            new CourseBuilder(owner).WithName("四間飛車講座1").CreatedAt(Now.AddDays(-1)).Build(),
            new CourseBuilder(owner).WithName("四間飛車講座2").CreatedAt(Now.AddDays(-2)).Build(),
            new CourseBuilder(owner).WithName("四間飛車講座3").CreatedAt(Now.AddDays(-3)).Build()
        );
        var keyword = Uri.EscapeDataString("四間飛車");

        var firstPage = await ReadAsync<SearchCoursesResponse>(
            await CreateClient().GetAsync($"/api/courses/search?keyword={keyword}&limit=2&offset=0")
        );
        var lastPage = await ReadAsync<SearchCoursesResponse>(
            await CreateClient().GetAsync($"/api/courses/search?keyword={keyword}&limit=2&offset=2")
        );

        Assert.Equal(["四間飛車講座1", "四間飛車講座2"], firstPage.Courses.Select(c => c.Name));
        Assert.Equal(3, firstPage.TotalCount);
        Assert.Equal(["四間飛車講座3"], lastPage.Courses.Select(c => c.Name));
        Assert.Equal(3, lastPage.TotalCount);
    }

    [Fact]
    public async Task 講座検索の結果は講座内の順に並んだ公開中の記事を返す()
    {
        var owner = new UserBuilder().WithName("owner").Build();
        var course = new CourseBuilder(owner).WithName("四間飛車講座").Build();
        var second = new ArticleBuilder(owner).WithTitle("第2回").InCourse(course, 2).Build();
        var first = new ArticleBuilder(owner).WithTitle("第1回").InCourse(course, 1).Build();
        await SeedAsync(
            owner,
            course,
            second,
            first,
            new ArticleBuilder(owner).WithTitle("下書き記事").InCourse(course, 3).Draft().Build()
        );

        var response = await CreateClient().GetAsync($"/api/courses/search?keyword={Uri.EscapeDataString("四間飛車")}");

        var body = await ReadAsync<SearchCoursesResponse>(response);
        var dto = Assert.Single(body.Courses);
        Assert.Equal("owner", dto.UserName);
        Assert.Equal([first.Id, second.Id], dto.ArticleIds);
        Assert.Equal(["第1回", "第2回"], dto.ArticleNames);
    }

    [Fact]
    public async Task キーワードが無い講座検索は400を返す()
    {
        var response = await CreateClient().GetAsync("/api/courses/search");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    #endregion

    #region GET /api/courses/my

    [Fact]
    public async Task 自分の講座一覧は下書きも含めて返す()
    {
        var owner = new UserBuilder().Build();
        var otherUser = new UserBuilder().Build();
        var draftCourse = new CourseBuilder(owner).WithName("下書きの講座").Draft().CreatedAt(Now.AddDays(-1)).Build();
        await SeedAsync(
            owner,
            otherUser,
            draftCourse,
            new CourseBuilder(owner).WithName("公開中の講座").CreatedAt(Now.AddDays(-2)).Build(),
            new CourseBuilder(otherUser).WithName("他人の講座").Build(),
            new ArticleBuilder(owner).WithTitle("下書き記事").InCourse(draftCourse, 1).Draft().Build()
        );

        var response = await CreateClientAs(owner).GetAsync("/api/courses/my");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync<GetMyCoursesResponse>(response);
        Assert.Equal(["下書きの講座", "公開中の講座"], body.Courses.Select(c => c.Name));
        Assert.Equal(["下書き記事"], body.Courses[0].ArticleNames);
    }

    [Fact]
    public async Task 自分の講座一覧は予約投稿を含む記事を講座内の順に返す()
    {
        var owner = new UserBuilder().WithName("owner").Build();
        var course = new CourseBuilder(owner).Build();
        var scheduled = new ArticleBuilder(owner).WithTitle("第2回").InCourse(course, 2).PublishedAt(Now.AddDays(1)).Build();
        var first = new ArticleBuilder(owner).WithTitle("第1回").InCourse(course, 1).Build();
        await SeedAsync(owner, course, scheduled, first);

        var response = await CreateClientAs(owner).GetAsync("/api/courses/my");

        var body = await ReadAsync<GetMyCoursesResponse>(response);
        var dto = Assert.Single(body.Courses);
        Assert.Equal("owner", dto.UserName);
        Assert.Equal([first.Id, scheduled.Id], dto.ArticleIds);
        Assert.Equal(["第1回", "第2回"], dto.ArticleNames);
    }

    [Fact]
    public async Task 未認証では自分の講座一覧を取得できない()
    {
        var response = await CreateClient().GetAsync("/api/courses/my");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    #endregion

    #region GET /api/courses/author/{authorId}

    [Fact]
    public async Task 作者別の講座一覧は公開中の講座だけを返す()
    {
        var owner = new UserBuilder().WithName("owner").Build();
        var otherUser = new UserBuilder().Build();
        await SeedAsync(
            owner,
            otherUser,
            new CourseBuilder(owner).WithName("古い講座").CreatedAt(Now.AddDays(-3)).Build(),
            new CourseBuilder(owner).WithName("新しい講座").CreatedAt(Now.AddDays(-1)).Build(),
            new CourseBuilder(owner).WithName("下書きの講座").Draft().Build(),
            new CourseBuilder(owner).WithName("予約公開の講座").PublishedAt(Now.AddDays(1)).Build(),
            new CourseBuilder(otherUser).WithName("他人の講座").Build()
        );

        var response = await CreateClient().GetAsync($"/api/courses/author/{owner.Id.Value}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync<GetCoursesByAuthorResponse>(response);
        Assert.Equal(owner.Id, body.AuthorId);
        Assert.Equal("owner", body.AuthorName);
        Assert.Equal(["新しい講座", "古い講座"], body.Courses.Select(c => c.Name));
    }

    [Fact]
    public async Task 作者別の講座一覧に未公開の記事は含まれない()
    {
        var owner = new UserBuilder().Build();
        var course = new CourseBuilder(owner).Build();
        await SeedAsync(
            owner,
            course,
            new ArticleBuilder(owner).WithTitle("公開記事").InCourse(course, 1).Build(),
            new ArticleBuilder(owner).WithTitle("下書き記事").InCourse(course, 2).Draft().Build(),
            new ArticleBuilder(owner).WithTitle("予約投稿記事").InCourse(course, 3).PublishedAt(Now.AddDays(1)).Build()
        );

        var response = await CreateClient().GetAsync($"/api/courses/author/{owner.Id.Value}");

        var body = await ReadAsync<GetCoursesByAuthorResponse>(response);
        Assert.Equal(["公開記事"], Assert.Single(body.Courses).ArticleNames);
    }

    [Fact]
    public async Task 作者別の講座一覧の記事は講座内の順に並ぶ()
    {
        var owner = new UserBuilder().Build();
        var course = new CourseBuilder(owner).Build();
        var second = new ArticleBuilder(owner).WithTitle("第2回").InCourse(course, 2).Build();
        var first = new ArticleBuilder(owner).WithTitle("第1回").InCourse(course, 1).Build();
        await SeedAsync(owner, course, second, first);

        var response = await CreateClient().GetAsync($"/api/courses/author/{owner.Id.Value}");

        var body = await ReadAsync<GetCoursesByAuthorResponse>(response);
        var dto = Assert.Single(body.Courses);
        Assert.Equal(["第1回", "第2回"], dto.ArticleNames);
        Assert.Equal([first.Id, second.Id], dto.ArticleIds);
    }

    [Fact]
    public async Task 作者別の講座一覧は指定した範囲と公開中の総件数を返す()
    {
        var owner = new UserBuilder().Build();
        var liker = new UserBuilder().Build();
        var middle = new CourseBuilder(owner).WithName("2日前").CreatedAt(Now.AddDays(-2)).Build();
        await SeedAsync(
            owner,
            liker,
            new CourseBuilder(owner).WithName("1日前").CreatedAt(Now.AddDays(-1)).Build(),
            middle,
            new CourseBuilder(owner).WithName("3日前").CreatedAt(Now.AddDays(-3)).Build(),
            new CourseBuilder(owner).WithName("下書き").Draft().Build(),
            TestEntity.CourseLike(liker, middle)
        );

        var response = await CreateClient().GetAsync($"/api/courses/author/{owner.Id.Value}?limit=1&offset=1");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync<GetCoursesByAuthorResponse>(response);
        var dto = Assert.Single(body.Courses);
        Assert.Equal("2日前", dto.Name);
        Assert.Equal(1, dto.LikeCount);
        Assert.Equal(3, body.TotalCount);
    }

    [Fact]
    public async Task 作者別の講座一覧で範囲外の位置を指定すると400を返す()
    {
        var response = await CreateClient().GetAsync($"/api/courses/author/{Guid.CreateVersion7()}?offset=-1");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    #endregion

    #region GET /api/courses/tag/{tagName}

    [Fact]
    public async Task タグ別の講座一覧は公開中の記事にタグが付いた公開中の講座だけを返す()
    {
        var owner = new UserBuilder().WithName("owner").Build();
        var tag = TestEntity.Tag("Shogi");
        var otherTag = TestEntity.Tag("囲碁");
        var tagged = new CourseBuilder(owner).WithName("タグ付きの講座").Build();
        var draftCourse = new CourseBuilder(owner).WithName("下書きの講座").Draft().Build();
        var draftArticleOnly = new CourseBuilder(owner).WithName("下書きの記事だけタグ付きの講座").Build();
        var otherTagged = new CourseBuilder(owner).WithName("別タグの講座").Build();
        var taggedArticle = new ArticleBuilder(owner).WithTitle("第1回").InCourse(tagged, 1).Build();
        var untaggedArticle = new ArticleBuilder(owner).WithTitle("第2回").InCourse(tagged, 2).Build();
        var draftCourseArticle = new ArticleBuilder(owner).InCourse(draftCourse, 1).Draft().Build();
        var draftArticle = new ArticleBuilder(owner).InCourse(draftArticleOnly, 1).Draft().Build();
        var otherTaggedArticle = new ArticleBuilder(owner).InCourse(otherTagged, 1).Build();
        var single = new ArticleBuilder(owner).Build();
        await SeedAsync(
            owner,
            tag,
            otherTag,
            tagged,
            draftCourse,
            draftArticleOnly,
            otherTagged,
            taggedArticle,
            untaggedArticle,
            draftCourseArticle,
            draftArticle,
            otherTaggedArticle,
            single,
            TestEntity.ArticleTag(taggedArticle, tag),
            TestEntity.ArticleTag(draftCourseArticle, tag),
            TestEntity.ArticleTag(draftArticle, tag),
            TestEntity.ArticleTag(otherTaggedArticle, otherTag),
            TestEntity.ArticleTag(single, tag)
        );

        // タグ名の大文字小文字は区別しない
        var response = await CreateClient().GetAsync("/api/courses/tag/shogi");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync<GetCoursesByTagResponse>(response);
        var dto = Assert.Single(body.Courses);
        Assert.Equal("タグ付きの講座", dto.Name);
        Assert.Equal("owner", dto.UserName);
        Assert.Equal(["第1回", "第2回"], dto.ArticleNames);
        Assert.Equal(1, body.TotalCount);
    }

    [Fact]
    public async Task タグ別の講座一覧は複数の記事に同じタグが付いていても講座を1件として返す()
    {
        var owner = new UserBuilder().Build();
        var tag = TestEntity.Tag("Shogi");
        var course = new CourseBuilder(owner).Build();
        var first = new ArticleBuilder(owner).InCourse(course, 1).Build();
        var second = new ArticleBuilder(owner).InCourse(course, 2).Build();
        await SeedAsync(
            owner,
            tag,
            course,
            first,
            second,
            TestEntity.ArticleTag(first, tag),
            TestEntity.ArticleTag(second, tag)
        );

        var response = await CreateClient().GetAsync("/api/courses/tag/Shogi");

        var body = await ReadAsync<GetCoursesByTagResponse>(response);
        Assert.Single(body.Courses);
        Assert.Equal(1, body.TotalCount);
    }

    [Fact]
    public async Task タグ別の講座一覧は作成日時の新しい順に指定した範囲を返す()
    {
        var owner = new UserBuilder().Build();
        var tag = TestEntity.Tag("Shogi");
        var newest = new CourseBuilder(owner).WithName("1日前").CreatedAt(Now.AddDays(-1)).Build();
        var middle = new CourseBuilder(owner).WithName("2日前").CreatedAt(Now.AddDays(-2)).Build();
        var oldest = new CourseBuilder(owner).WithName("3日前").CreatedAt(Now.AddDays(-3)).Build();
        var newestArticle = new ArticleBuilder(owner).InCourse(newest, 1).Build();
        var middleArticle = new ArticleBuilder(owner).InCourse(middle, 1).Build();
        var oldestArticle = new ArticleBuilder(owner).InCourse(oldest, 1).Build();
        await SeedAsync(
            owner,
            tag,
            newest,
            middle,
            oldest,
            newestArticle,
            middleArticle,
            oldestArticle,
            TestEntity.ArticleTag(newestArticle, tag),
            TestEntity.ArticleTag(middleArticle, tag),
            TestEntity.ArticleTag(oldestArticle, tag)
        );

        var response = await CreateClient().GetAsync("/api/courses/tag/Shogi?limit=1&offset=1");

        var body = await ReadAsync<GetCoursesByTagResponse>(response);
        Assert.Equal(["2日前"], body.Courses.Select(c => c.Name));
        Assert.Equal(3, body.TotalCount);
    }

    [Fact]
    public async Task タグ別の講座一覧で存在しないタグを指定すると空を返す()
    {
        var response = await CreateClient().GetAsync("/api/courses/tag/存在しないタグ");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync<GetCoursesByTagResponse>(response);
        Assert.Empty(body.Courses);
        Assert.Equal(0, body.TotalCount);
    }

    [Fact]
    public async Task タグ別の講座一覧で範囲外の件数を指定すると400を返す()
    {
        var response = await CreateClient().GetAsync("/api/courses/tag/Shogi?limit=101");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    #endregion

    #region POST /api/courses

    [Fact]
    public async Task 講座を作成すると下書きとして保存される()
    {
        var owner = new UserBuilder().Build();
        await SeedAsync(owner);

        var response = await CreateClientAs(owner).PostAsJsonAsync("/api/courses", new { name = "四間飛車講座" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadAsync<CreateCourseResponse>(response);
        Assert.Equal("四間飛車講座", body.Course.Name);
        Assert.False(body.Course.IsPublished);
        var saved = await QueryAsync(db => db.Courses.SingleAsync());
        Assert.Equal(body.Course.Id, saved.Id);
        Assert.Equal(owner.Id, saved.UserId);
        Assert.Null(saved.PublishedAt);
        Assert.Equal(Now, saved.CreatedAt);
    }

    [Fact]
    public async Task 講座名が空や長すぎる場合は作成できない()
    {
        var owner = new UserBuilder().Build();
        await SeedAsync(owner);
        var client = CreateClientAs(owner);

        var empty = await client.PostAsJsonAsync("/api/courses", new { name = "" });
        var tooLong = await client.PostAsJsonAsync("/api/courses", new { name = new string('あ', 101) });

        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Assert.Equal(0, await QueryAsync(db => db.Courses.CountAsync()));
    }

    [Fact]
    public async Task 未認証では講座を作成できない()
    {
        var response = await CreateClient().PostAsJsonAsync("/api/courses", new { name = "講座" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task メール未認証のユーザーは講座を作成できない()
    {
        var owner = new UserBuilder().EmailUnverified().Build();
        await SeedAsync(owner);

        var response = await CreateClientAs(owner).PostAsJsonAsync("/api/courses", new { name = "講座" });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(ErrorCode.EmailNotVerified, (await ReadAsync<ErrorResponse>(response)).Code);
        Assert.Equal(0, await QueryAsync(db => db.Courses.CountAsync()));
    }

    #endregion

    #region GET /api/courses/{id}

    [Fact]
    public async Task 講座の内容は公開中の記事だけを順序どおりに返す()
    {
        var owner = new UserBuilder().WithName("owner").Build();
        var course = new CourseBuilder(owner).WithName("四間飛車講座").Build();
        await SeedAsync(
            owner,
            course,
            new ArticleBuilder(owner).WithTitle("第2回").InCourse(course, 2).Build(),
            new ArticleBuilder(owner).WithTitle("第1回").InCourse(course, 1).Build(),
            new ArticleBuilder(owner).WithTitle("第3回（下書き）").InCourse(course, 3).Draft().Build(),
            new ArticleBuilder(owner).WithTitle("第4回（予約投稿）").InCourse(course, 4).PublishedAt(Now.AddDays(1)).Build()
        );

        var response = await CreateClient().GetAsync($"/api/courses/{course.Id.Value}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = (await ReadAsync<GetCourseContentResponse>(response)).Course;
        Assert.Equal("四間飛車講座", body.Name);
        Assert.Equal("owner", body.UserName);
        Assert.True(body.IsPublished);
        Assert.Equal(["第1回", "第2回"], body.Articles.Select(a => a.Title));
    }

    [Fact]
    public async Task 講座の内容はいいね数とログインユーザーがいいね済みかを返す()
    {
        var owner = new UserBuilder().Build();
        var reader = new UserBuilder().Build();
        var course = new CourseBuilder(owner).LikedBy(reader).Build();
        await SeedAsync(owner, reader, course);
        var url = $"/api/courses/{course.Id.Value}";

        var liked = await ReadAsync<GetCourseContentResponse>(await CreateClientAs(reader).GetAsync(url));
        Assert.Equal(1, liked.Course.LikeCount);
        Assert.True(liked.IsLiked);

        Assert.False((await ReadAsync<GetCourseContentResponse>(await CreateClientAs(owner).GetAsync(url))).IsLiked);
        Assert.False((await ReadAsync<GetCourseContentResponse>(await CreateClient().GetAsync(url))).IsLiked);
    }

    [Fact]
    public async Task 下書きの講座は作成者本人だけが取得できる()
    {
        var owner = new UserBuilder().Build();
        var otherUser = new UserBuilder().Build();
        var course = new CourseBuilder(owner).Draft().Build();
        await SeedAsync(owner, otherUser, course);
        var url = $"/api/courses/{course.Id.Value}";

        Assert.Equal(HttpStatusCode.NotFound, (await CreateClient().GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await CreateClientAs(otherUser).GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await CreateClientAs(owner).GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task 予約公開の講座は公開日時を過ぎると取得できるようになる()
    {
        var publishAt = Now.AddHours(1);
        var owner = new UserBuilder().Build();
        var course = new CourseBuilder(owner).PublishedAt(publishAt).Build();
        await SeedAsync(owner, course);
        var url = $"/api/courses/{course.Id.Value}";
        var client = CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync(url)).StatusCode);

        TimeProvider.SetUtcNow(publishAt);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task 存在しない講座は404を返す()
    {
        var response = await CreateClient().GetAsync($"/api/courses/{Guid.CreateVersion7()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    #endregion

    #region POST /api/courses/{id}/like

    [Fact]
    public async Task 講座のいいねは押すたびに付与と解除が切り替わる()
    {
        var owner = new UserBuilder().Build();
        var reader = new UserBuilder().Build();
        var otherReader = new UserBuilder().Build();
        var course = new CourseBuilder(owner).LikedBy(otherReader).Build();
        await SeedAsync(owner, reader, otherReader, course);
        var client = CreateClientAs(reader);
        var url = $"/api/courses/{course.Id.Value}/like";

        var liked = await ReadAsync<ToggleCourseLikeResponse>(await client.PostAsync(url, null));
        Assert.True(liked.IsLiked);
        Assert.Equal(2, liked.CurrentLikeCount);

        var unliked = await ReadAsync<ToggleCourseLikeResponse>(await client.PostAsync(url, null));
        Assert.False(unliked.IsLiked);
        Assert.Equal(1, unliked.CurrentLikeCount);
        Assert.Equal([otherReader.Id], await QueryAsync(db => db.CourseLikes.Select(l => l.UserId).ToListAsync()));
    }

    [Fact]
    public async Task 存在しない講座にはいいねできない()
    {
        var reader = new UserBuilder().Build();
        await SeedAsync(reader);

        var response = await CreateClientAs(reader).PostAsync($"/api/courses/{Guid.CreateVersion7()}/like", null);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(0, await QueryAsync(db => db.CourseLikes.CountAsync()));
    }

    [Fact]
    public async Task 未公開の講座には作成者以外はいいねできない()
    {
        var owner = new UserBuilder().Build();
        var reader = new UserBuilder().Build();
        var draft = new CourseBuilder(owner).Draft().Build();
        var scheduled = new CourseBuilder(owner).PublishedAt(Now.AddHours(1)).Build();
        await SeedAsync(owner, reader, draft, scheduled);
        var client = CreateClientAs(reader);

        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsync($"/api/courses/{draft.Id.Value}/like", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsync($"/api/courses/{scheduled.Id.Value}/like", null)).StatusCode);
        Assert.Equal(0, await QueryAsync(db => db.CourseLikes.CountAsync()));
    }

    [Fact]
    public async Task 下書きに戻された講座でもいいね済みなら解除できる()
    {
        var owner = new UserBuilder().Build();
        var reader = new UserBuilder().Build();
        var draft = new CourseBuilder(owner).Draft().LikedBy(reader).Build();
        await SeedAsync(owner, reader, draft);

        var response = await CreateClientAs(reader).PostAsync($"/api/courses/{draft.Id.Value}/like", null);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False((await ReadAsync<ToggleCourseLikeResponse>(response)).IsLiked);
        Assert.Equal(0, await QueryAsync(db => db.CourseLikes.CountAsync()));
    }

    [Fact]
    public async Task 未認証では講座にいいねできない()
    {
        var owner = new UserBuilder().Build();
        var course = new CourseBuilder(owner).Build();
        await SeedAsync(owner, course);

        var response = await CreateClient().PostAsync($"/api/courses/{course.Id.Value}/like", null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task メール未認証のユーザーは講座にいいねできない()
    {
        var owner = new UserBuilder().Build();
        var reader = new UserBuilder().EmailUnverified().Build();
        var course = new CourseBuilder(owner).Build();
        await SeedAsync(owner, reader, course);

        var response = await CreateClientAs(reader).PostAsync($"/api/courses/{course.Id.Value}/like", null);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(ErrorCode.EmailNotVerified, (await ReadAsync<ErrorResponse>(response)).Code);
        Assert.Equal(0, await QueryAsync(db => db.CourseLikes.CountAsync()));
    }

    #endregion

    #region GET /api/courses/{id}/for-edit

    [Fact]
    public async Task 編集用の講座内容は未公開の記事も含めて返す()
    {
        var owner = new UserBuilder().Build();
        var course = new CourseBuilder(owner).Draft().Build();
        await SeedAsync(
            owner,
            course,
            new ArticleBuilder(owner).WithTitle("第2回（下書き）").InCourse(course, 2).Draft().Build(),
            new ArticleBuilder(owner).WithTitle("第1回").InCourse(course, 1).Build()
        );

        var response = await CreateClientAs(owner).GetAsync($"/api/courses/{course.Id.Value}/for-edit");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = (await ReadAsync<GetCourseContentForEditResponse>(response)).Course;
        Assert.Equal(["第1回", "第2回（下書き）"], body.Articles.Select(a => a.Title));
        Assert.Equal([true, false], body.Articles.Select(a => a.IsPublished));
    }

    [Fact]
    public async Task 作成者以外は編集用の講座内容を取得できない()
    {
        var owner = new UserBuilder().Build();
        var otherUser = new UserBuilder().Build();
        var course = new CourseBuilder(owner).Build();
        await SeedAsync(owner, otherUser, course);
        var url = $"/api/courses/{course.Id.Value}/for-edit";

        Assert.Equal(HttpStatusCode.Unauthorized, (await CreateClient().GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await CreateClientAs(otherUser).GetAsync(url)).StatusCode);
    }

    #endregion

    #region PUT /api/courses/{id}

    [Fact]
    public async Task メール未認証のユーザーは自分の講座でも更新できない()
    {
        var owner = new UserBuilder().EmailUnverified().Build();
        var course = new CourseBuilder(owner).WithName("旧講座名").Build();
        await SeedAsync(owner, course);

        var response = await CreateClientAs(owner).PutAsJsonAsync(
            $"/api/courses/{course.Id.Value}",
            new { name = "新講座名" }
        );

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(ErrorCode.EmailNotVerified, (await ReadAsync<ErrorResponse>(response)).Code);
        Assert.Equal("旧講座名", (await QueryAsync(db => db.Courses.SingleAsync())).Name);
    }

    [Fact]
    public async Task 作成者は講座名を更新できる()
    {
        var owner = new UserBuilder().Build();
        var course = new CourseBuilder(owner).WithName("旧講座名").PublishedAt(Now.AddDays(-5)).Build();
        await SeedAsync(owner, course);

        var response = await CreateClientAs(owner).PutAsJsonAsync(
            $"/api/courses/{course.Id.Value}",
            new { name = "新講座名" }
        );

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(Now, (await ReadAsync<UpdateCourseResponse>(response)).UpdatedAt);
        var saved = await QueryAsync(db => db.Courses.SingleAsync());
        Assert.Equal("新講座名", saved.Name);
        Assert.Equal(Now, saved.UpdatedAt);
        // 公開済みの講座の公開日時は変わらない
        Assert.Equal(Now.AddDays(-5), saved.PublishedAt);
    }

    [Fact]
    public async Task 講座を公開すると下書きの記事も同時に公開される()
    {
        var owner = new UserBuilder().Build();
        var course = new CourseBuilder(owner).Draft().Build();
        await SeedAsync(
            owner,
            course,
            new ArticleBuilder(owner).WithTitle("下書き記事").InCourse(course, 1).Draft().Build(),
            new ArticleBuilder(owner).WithTitle("公開済み記事").InCourse(course, 2).PublishedAt(Now.AddDays(-5)).Build()
        );

        var response = await CreateClientAs(owner).PutAsJsonAsync(
            $"/api/courses/{course.Id.Value}",
            new { isPublished = true }
        );

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(Now, (await QueryAsync(db => db.Courses.SingleAsync())).PublishedAt);
        var articles = await QueryAsync(db => db.Articles.OrderBy(a => a.ArticleOrder).ToListAsync());
        Assert.Equal([Now, Now.AddDays(-5)], articles.Select(a => a.PublishedAt!.Value));
    }

    [Fact]
    public async Task 公開日時を指定すると講座と下書きの記事が予約公開になる()
    {
        var scheduledAt = Now.AddDays(3);
        var owner = new UserBuilder().Build();
        var course = new CourseBuilder(owner).Draft().Build();
        await SeedAsync(owner, course, new ArticleBuilder(owner).InCourse(course, 1).Draft().Build());

        var response = await CreateClientAs(owner).PutAsJsonAsync(
            $"/api/courses/{course.Id.Value}",
            new { isPublished = true, publishedAt = scheduledAt }
        );

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(scheduledAt, (await QueryAsync(db => db.Courses.SingleAsync())).PublishedAt);
        Assert.Equal(scheduledAt, (await QueryAsync(db => db.Articles.SingleAsync())).PublishedAt);
    }

    [Fact]
    public async Task 予約公開中の講座を即時公開すると講座に合わせて予約された記事も公開される()
    {
        var scheduledAt = Now.AddDays(3);
        var ownScheduledAt = Now.AddDays(7);
        var owner = new UserBuilder().Build();
        var course = new CourseBuilder(owner).PublishedAt(scheduledAt).Build();
        await SeedAsync(
            owner,
            course,
            new ArticleBuilder(owner).InCourse(course, 1).PublishedAt(scheduledAt).Build(),
            new ArticleBuilder(owner).InCourse(course, 2).PublishedAt(ownScheduledAt).Build()
        );

        var response = await CreateClientAs(owner).PutAsJsonAsync(
            $"/api/courses/{course.Id.Value}",
            new { isPublished = true }
        );

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(Now, (await QueryAsync(db => db.Courses.SingleAsync())).PublishedAt);
        var articles = await QueryAsync(db => db.Articles.OrderBy(a => a.ArticleOrder).ToListAsync());
        // 記事個別に設定した予約日時は維持する
        Assert.Equal([Now, ownScheduledAt], articles.Select(a => a.PublishedAt!.Value));
    }

    [Fact]
    public async Task 作成者以外は講座を更新できない()
    {
        var owner = new UserBuilder().Build();
        var otherUser = new UserBuilder().Build();
        var course = new CourseBuilder(owner).WithName("講座名").Build();
        await SeedAsync(owner, otherUser, course);
        var url = $"/api/courses/{course.Id.Value}";
        var payload = new { name = "書き換え" };

        Assert.Equal(HttpStatusCode.Unauthorized, (await CreateClient().PutAsJsonAsync(url, payload)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await CreateClientAs(otherUser).PutAsJsonAsync(url, payload)).StatusCode);
        Assert.Equal("講座名", (await QueryAsync(db => db.Courses.SingleAsync())).Name);
    }

    #endregion

    #region DELETE /api/courses/{id}

    [Fact]
    public async Task メール未認証のユーザーは自分の講座でも削除できない()
    {
        var owner = new UserBuilder().EmailUnverified().Build();
        var course = new CourseBuilder(owner).Build();
        await SeedAsync(owner, course);

        var response = await CreateClientAs(owner).DeleteAsync($"/api/courses/{course.Id.Value}");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(ErrorCode.EmailNotVerified, (await ReadAsync<ErrorResponse>(response)).Code);
        Assert.Equal(1, await QueryAsync(db => db.Courses.CountAsync()));
    }

    [Fact]
    public async Task 作成者は講座を削除でき_講座の記事も削除される()
    {
        var owner = new UserBuilder().Build();
        var course = new CourseBuilder(owner).Build();
        var singleArticle = new ArticleBuilder(owner).WithTitle("単体記事").Build();
        await SeedAsync(owner, course, singleArticle, new ArticleBuilder(owner).InCourse(course, 1).Build());

        var response = await CreateClientAs(owner).DeleteAsync($"/api/courses/{course.Id.Value}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(0, await QueryAsync(db => db.Courses.CountAsync()));
        Assert.Equal([singleArticle.Id], await QueryAsync(db => db.Articles.Select(a => a.Id).ToListAsync()));
    }

    [Fact]
    public async Task 作成者以外は講座を削除できない()
    {
        var owner = new UserBuilder().Build();
        var otherUser = new UserBuilder().Build();
        var course = new CourseBuilder(owner).Build();
        await SeedAsync(owner, otherUser, course);
        var url = $"/api/courses/{course.Id.Value}";

        Assert.Equal(HttpStatusCode.Unauthorized, (await CreateClient().DeleteAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await CreateClientAs(otherUser).DeleteAsync(url)).StatusCode);
        Assert.Equal(1, await QueryAsync(db => db.Courses.CountAsync()));
    }

    [Fact]
    public async Task 存在しない講座は削除できない()
    {
        var user = new UserBuilder().Build();
        await SeedAsync(user);

        var response = await CreateClientAs(user).DeleteAsync($"/api/courses/{Guid.CreateVersion7()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    #endregion
}
