using NariNoteBackend.Application.Service;

namespace NariNoteBackend.Application;

public static class ApplicationServiceInstaller
{
    public static void AddApplicationServices(this IServiceCollection services)
    {
        // Register services
        services.AddScoped<CreateArticleService>();
        services.AddScoped<CreateCourseService>();
        services.AddScoped<UpdateArticleService>();
        services.AddScoped<UpdateCourseService>();
        services.AddScoped<DeleteArticleService>();
        services.AddScoped<DeleteCourseService>();
        services.AddScoped<GetArticlesService>();
        services.AddScoped<GetCoursesService>();
        services.AddScoped<GetArticlesByAuthorService>();
        services.AddScoped<GetMyArticlesService>();
        services.AddScoped<GetCoursesByAuthorService>();
        services.AddScoped<GetCoursesByTagService>();
        services.AddScoped<GetMyCoursesService>();
        services.AddScoped<GetArticlesByTagService>();
        services.AddScoped<GetArticleContentService>();
        services.AddScoped<GetArticleCommentsService>();
        services.AddScoped<GetCourseContentService>();
        services.AddScoped<GetCourseContentForEditService>();
        services.AddScoped<GetUserProfileService>();
        services.AddScoped<UpdateUserProfileService>();
        services.AddScoped<UpdatePasswordService>();
        services.AddScoped<WithdrawService>();
        services.AddScoped<SignUpService>();
        services.AddScoped<VerifyEmailService>();
        services.AddScoped<ResendVerificationEmailService>();
        services.AddScoped<SignInService>();
        services.AddScoped<GetCurrentUserService>();
        services.AddScoped<LogoutService>();
        services.AddScoped<HealthCheckService>();
        services.AddScoped<GetHealthService>();
        services.AddScoped<ToggleLikeService>();
        services.AddScoped<ToggleCourseLikeService>();
        services.AddScoped<GetDraftArticlesService>();
        services.AddScoped<SearchArticlesService>();
        services.AddScoped<SearchCoursesService>();
        services.AddScoped<ToggleFollowService>();
        services.AddScoped<CreateCommentService>();
        services.AddScoped<GetFollowersService>();
        services.AddScoped<GetFollowingsService>();
        services.AddScoped<GetLikedArticlesService>();
        services.AddScoped<GetPopularTagsService>();
        services.AddScoped<ForgotPasswordService>();
        services.AddScoped<ResetPasswordService>();
        services.AddScoped<UploadUserIconService>();
        services.AddScoped<UploadArticleImageService>();
        services.AddScoped<GetMyPlaybooksService>();
        services.AddScoped<CreatePlaybookService>();
        services.AddScoped<DeletePlaybookService>();
        services.AddScoped<UpdatePlaybookService>();
        services.AddScoped<GetPlaybookService>();
        services.AddScoped<InspectPlaybookBoardService>();
        services.AddScoped<SavePlaybookService>();
        services.AddScoped<DeletePlaybookTransitionService>();
        services.AddScoped<DeletePlaybookNodeService>();
        services.AddScoped<UnlinkPlaybookNodeService>();
        services.AddScoped<UpdatePlaybookNodeService>();
        services.AddScoped<MergePlaybookNodesService>();
        services.AddScoped<SplitPlaybookBoardService>();
        services.AddScoped<UpdatePlaybookTransitionService>();
    }
}
