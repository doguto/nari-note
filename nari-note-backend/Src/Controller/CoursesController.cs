using System.ComponentModel.DataAnnotations;
﻿using Microsoft.AspNetCore.Mvc;
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Filter;

namespace NariNoteBackend.Controller;

[ApiController]
[Route("api/[controller]")]
public class CoursesController : ApplicationController
{
    readonly CreateCourseService createCourseService;
    readonly DeleteCourseService deleteCourseService;
    readonly GetCourseContentService getCourseContentService;
    readonly GetCourseContentForEditService getCourseContentForEditService;
    readonly GetCoursesService getCoursesService;
    readonly GetCoursesByAuthorService getCoursesByAuthorService;
    readonly GetCoursesByTagService getCoursesByTagService;
    readonly GetMyCoursesService getMyCoursesService;
    readonly SearchCoursesService searchCoursesService;
    readonly ToggleCourseLikeService toggleCourseLikeService;
    readonly UpdateCourseService updateCourseService;

    public CoursesController(
        CreateCourseService createCourseService,
        DeleteCourseService deleteCourseService,
        UpdateCourseService updateCourseService,
        GetCoursesService getCoursesService,
        GetCoursesByAuthorService getCoursesByAuthorService,
        GetCoursesByTagService getCoursesByTagService,
        GetMyCoursesService getMyCoursesService,
        GetCourseContentService getCourseContentService,
        GetCourseContentForEditService getCourseContentForEditService,
        SearchCoursesService searchCoursesService,
        ToggleCourseLikeService toggleCourseLikeService
    )
    {
        this.createCourseService = createCourseService;
        this.deleteCourseService = deleteCourseService;
        this.updateCourseService = updateCourseService;
        this.getCourseContentService = getCourseContentService;
        this.getCourseContentForEditService = getCourseContentForEditService;
        this.getCoursesService = getCoursesService;
        this.getCoursesByAuthorService = getCoursesByAuthorService;
        this.getCoursesByTagService = getCoursesByTagService;
        this.getMyCoursesService = getMyCoursesService;
        this.searchCoursesService = searchCoursesService;
        this.toggleCourseLikeService = toggleCourseLikeService;
    }

    [HttpGet]
    [Auth(AuthLevel.Anonymous)]
    public async Task<ActionResult<GetCoursesResponse>> GetCourses(
        [FromQuery] int limit = 20, [FromQuery] int offset = 0
    )
    {
        var request = new GetCoursesRequest { Limit = limit, Offset = offset };
        var response = await getCoursesService.ExecuteAsync(request);
        return Ok(response);
    }

    [HttpGet("search")]
    [Auth(AuthLevel.Anonymous)]
    [ValidateModelState]
    public async Task<ActionResult<SearchCoursesResponse>> SearchCourses([FromQuery] SearchCoursesRequest request)
    {
        var response = await searchCoursesService.ExecuteAsync(request);
        return Ok(response);
    }

    [HttpGet("my")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult<GetMyCoursesResponse>> GetMyCourses()
    {
        var response = await getMyCoursesService.ExecuteAsync(UserId!.Value);
        return Ok(response);
    }

    [HttpGet("author/{authorId}")]
    [Auth(AuthLevel.Anonymous)]
    [ValidateModelState]
    public async Task<ActionResult<GetCoursesByAuthorResponse>> GetCoursesByAuthor(
        UserId authorId,
        [FromQuery, Range(1, 100, ErrorMessage = "取得件数は1から100の範囲で指定してください")] int limit = 20,
        [FromQuery, Range(0, int.MaxValue, ErrorMessage = "オフセットは0以上の値を指定してください")] int offset = 0
    )
    {
        var request = new GetCoursesByAuthorRequest { AuthorId = authorId, Limit = limit, Offset = offset };
        var response = await getCoursesByAuthorService.ExecuteAsync(request);
        return Ok(response);
    }

    [HttpGet("tag/{tagName}")]
    [Auth(AuthLevel.Anonymous)]
    [ValidateModelState]
    public async Task<ActionResult<GetCoursesByTagResponse>> GetCoursesByTag(
        string tagName,
        [FromQuery, Range(1, 100, ErrorMessage = "取得件数は1から100の範囲で指定してください")] int limit = 20,
        [FromQuery, Range(0, int.MaxValue, ErrorMessage = "オフセットは0以上の値を指定してください")] int offset = 0
    )
    {
        var request = new GetCoursesByTagRequest { TagName = tagName, Limit = limit, Offset = offset };
        var response = await getCoursesByTagService.ExecuteAsync(request);
        return Ok(response);
    }

    [HttpPost]
    [Auth(AuthLevel.VerifiedEmail)]
    [ValidateModelState]
    public async Task<ActionResult<CreateCourseResponse>> CreateCourse([FromBody] CreateCourseRequest request)
    {
        var response = await createCourseService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpGet("{id}")]
    [Auth(AuthLevel.Optional)]
    public async Task<ActionResult<GetCourseContentResponse>> GetCourseContent(CourseId id)
    {
        var request = new GetCourseContentRequest { Id = id };
        var response = await getCourseContentService.ExecuteAsync(request, UserId);
        return Ok(response);
    }

    [HttpGet("{id}/for-edit")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult<GetCourseContentForEditResponse>> GetCourseContentForEdit(CourseId id)
    {
        var request = new GetCourseContentRequest { Id = id };
        var response = await getCourseContentForEditService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpDelete("{id}")]
    [Auth(AuthLevel.VerifiedEmail)]
    public async Task<ActionResult> DeleteCourse(CourseId id)
    {
        var request = new DeleteCourseRequest { Id = id };
        await deleteCourseService.ExecuteAsync(UserId!.Value, request);
        return NoContent();
    }

    [HttpPost("{id}/like")]
    [Auth(AuthLevel.VerifiedEmail)]
    public async Task<ActionResult<ToggleCourseLikeResponse>> ToggleCourseLike(CourseId id)
    {
        var request = new ToggleCourseLikeRequest
        {
            CourseId = id
        };
        var response = await this.toggleCourseLikeService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpPut("{id}")]
    [Auth(AuthLevel.VerifiedEmail)]
    [ValidateModelState]
    public async Task<ActionResult<UpdateCourseResponse>> UpdateCourse(CourseId id, [FromBody] UpdateCourseRequest request)
    {
        request.Id = id;
        var response = await updateCourseService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }
}
