using Microsoft.AspNetCore.Mvc;
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Filter;

namespace NariNoteBackend.Controller;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ApplicationController
{
    readonly ForgotPasswordService forgotPasswordService;
    readonly GetCurrentUserService getCurrentUserService;
    readonly LogoutService logoutService;
    readonly ResendVerificationEmailService resendVerificationEmailService;
    readonly ResetPasswordService resetPasswordService;
    readonly SignInService signInService;
    readonly SignUpService signUpService;
    readonly UpdatePasswordService updatePasswordService;
    readonly VerifyEmailService verifyEmailService;
    readonly WithdrawService withdrawService;

    public AuthController(
        SignUpService signUpService,
        SignInService signInService,
        GetCurrentUserService getCurrentUserService,
        LogoutService logoutService,
        VerifyEmailService verifyEmailService,
        ResendVerificationEmailService resendVerificationEmailService,
        UpdatePasswordService updatePasswordService,
        ForgotPasswordService forgotPasswordService,
        ResetPasswordService resetPasswordService,
        WithdrawService withdrawService
    )
    {
        this.signUpService = signUpService;
        this.signInService = signInService;
        this.getCurrentUserService = getCurrentUserService;
        this.logoutService = logoutService;
        this.verifyEmailService = verifyEmailService;
        this.resendVerificationEmailService = resendVerificationEmailService;
        this.updatePasswordService = updatePasswordService;
        this.forgotPasswordService = forgotPasswordService;
        this.resetPasswordService = resetPasswordService;
        this.withdrawService = withdrawService;
    }

    [HttpPost("signup")]
    [Auth(AuthLevel.Anonymous)]
    [ValidateModelState]
    public async Task<ActionResult<SignUpResponse>> SignUp([FromBody] SignUpRequest request)
    {
        var response = await this.signUpService.ExecuteAsync(request);
        return Ok(response);
    }

    [HttpPost("signin")]
    [Auth(AuthLevel.Anonymous)]
    [ValidateModelState]
    public async Task<ActionResult<AuthResponse>> SignIn([FromBody] SignInRequest request)
    {
        var response = await this.signInService.ExecuteAsync(request, Response);
        return Ok(response);
    }

    [HttpGet("me")]
    [Auth(AuthLevel.Optional)]
    public ActionResult<AuthResponse> GetCurrentUser()
    {
        var request = new GetCurrentUserRequest();
        var response = this.getCurrentUserService.Execute(request, UserId, UserName, IsEmailVerified);
        return Ok(response);
    }

    [HttpPost("verify-email")]
    [Auth(AuthLevel.Anonymous)]
    [ValidateModelState]
    public async Task<ActionResult<AuthResponse>> VerifyEmail([FromBody] VerifyEmailRequest request)
    {
        var response = await this.verifyEmailService.ExecuteAsync(request, Response);
        return Ok(response);
    }

    [HttpPost("resend-verification")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult<ResendVerificationEmailResponse>> ResendVerificationEmail()
    {
        var response = await this.resendVerificationEmailService.ExecuteAsync(UserId!.Value);
        return Ok(response);
    }

    [HttpPut("password")]
    [Auth(AuthLevel.Authenticated)]
    [ValidateModelState]
    public async Task<ActionResult<UpdatePasswordResponse>> UpdatePassword([FromBody] UpdatePasswordRequest request)
    {
        var response = await this.updatePasswordService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpPost("forgot-password")]
    [Auth(AuthLevel.Anonymous)]
    [ValidateModelState]
    public async Task<ActionResult<ForgotPasswordResponse>> ForgotPassword([FromBody] ForgotPasswordRequest request)
    {
        var response = await this.forgotPasswordService.ExecuteAsync(request);
        return Ok(response);
    }

    [HttpPost("reset-password")]
    [Auth(AuthLevel.Anonymous)]
    [ValidateModelState]
    public async Task<ActionResult<ResetPasswordResponse>> ResetPassword([FromBody] ResetPasswordRequest request)
    {
        var response = await this.resetPasswordService.ExecuteAsync(request);
        return Ok(response);
    }

    [HttpPost("logout")]
    [Auth(AuthLevel.Optional)]
    public async Task<ActionResult> Logout()
    {
        var request = new LogoutRequest();
        await this.logoutService.ExecuteAsync(request, Response);
        return NoContent();
    }

    [HttpPost("withdraw")]
    [Auth(AuthLevel.Authenticated)]
    [NoTransaction]
    [ValidateModelState]
    public async Task<ActionResult<WithdrawResponse>> Withdraw([FromBody] WithdrawRequest request)
    {
        var response = await this.withdrawService.ExecuteAsync(UserId!.Value, request, Response);
        return Ok(response);
    }
}
