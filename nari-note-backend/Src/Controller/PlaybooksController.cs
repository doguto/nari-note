using Microsoft.AspNetCore.Mvc;
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Controller.Result;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Filter;

namespace NariNoteBackend.Controller;

[ApiController]
[Route("api/[controller]")]
public class PlaybooksController : ApplicationController
{
    readonly AnalyzePlaybookBoardService analyzePlaybookBoardService;
    readonly CreatePlaybookService createPlaybookService;
    readonly DeletePlaybookService deletePlaybookService;
    readonly GetMyPlaybooksService getMyPlaybooksService;
    readonly GetPlaybookService getPlaybookService;
    readonly InspectPlaybookBoardService inspectPlaybookBoardService;
    readonly MergePlaybookNodesService mergePlaybookNodesService;
    readonly DeletePlaybookTransitionService deletePlaybookTransitionService;
    readonly DeletePlaybookNodeService deletePlaybookNodeService;
    readonly UnlinkPlaybookNodeService unlinkPlaybookNodeService;
    readonly SavePlaybookService savePlaybookService;
    readonly SplitPlaybookBoardService splitPlaybookBoardService;
    readonly UpdatePlaybookNodeService updatePlaybookNodeService;
    readonly UpdatePlaybookTransitionService updatePlaybookTransitionService;

    public PlaybooksController(
        AnalyzePlaybookBoardService analyzePlaybookBoardService,
        CreatePlaybookService createPlaybookService,
        DeletePlaybookService deletePlaybookService,
        GetMyPlaybooksService getMyPlaybooksService,
        GetPlaybookService getPlaybookService,
        InspectPlaybookBoardService inspectPlaybookBoardService,
        MergePlaybookNodesService mergePlaybookNodesService,
        DeletePlaybookTransitionService deletePlaybookTransitionService,
        DeletePlaybookNodeService deletePlaybookNodeService,
        UnlinkPlaybookNodeService unlinkPlaybookNodeService,
        SavePlaybookService savePlaybookService,
        SplitPlaybookBoardService splitPlaybookBoardService,
        UpdatePlaybookNodeService updatePlaybookNodeService,
        UpdatePlaybookTransitionService updatePlaybookTransitionService
    )
    {
        this.analyzePlaybookBoardService = analyzePlaybookBoardService;
        this.createPlaybookService = createPlaybookService;
        this.deletePlaybookService = deletePlaybookService;
        this.getMyPlaybooksService = getMyPlaybooksService;
        this.getPlaybookService = getPlaybookService;
        this.inspectPlaybookBoardService = inspectPlaybookBoardService;
        this.mergePlaybookNodesService = mergePlaybookNodesService;
        this.deletePlaybookTransitionService = deletePlaybookTransitionService;
        this.deletePlaybookNodeService = deletePlaybookNodeService;
        this.unlinkPlaybookNodeService = unlinkPlaybookNodeService;
        this.savePlaybookService = savePlaybookService;
        this.splitPlaybookBoardService = splitPlaybookBoardService;
        this.updatePlaybookNodeService = updatePlaybookNodeService;
        this.updatePlaybookTransitionService = updatePlaybookTransitionService;
    }

    [HttpGet("my")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult<GetMyPlaybooksResponse>> GetMyPlaybooks()
    {
        var response = await this.getMyPlaybooksService.ExecuteAsync(UserId!.Value);
        return Ok(response);
    }

    [HttpPost]
    [Auth(AuthLevel.Authenticated)]
    [ValidateModelState]
    public async Task<ActionResult<CreatePlaybookResponse>> CreatePlaybook([FromBody] CreatePlaybookRequest request)
    {
        var response = await this.createPlaybookService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpGet("{id}")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult<GetPlaybookResponse>> GetPlaybook(PlaybookId id)
    {
        var request = new GetPlaybookRequest { Id = id };
        var response = await this.getPlaybookService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpDelete("{id}")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult> DeletePlaybook(PlaybookId id)
    {
        var request = new DeletePlaybookRequest { Id = id };
        await this.deletePlaybookService.ExecuteAsync(UserId!.Value, request);
        return NoContent();
    }

    [HttpGet("{id}/inspection")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult<InspectPlaybookBoardResponse>> InspectPlaybookBoard(PlaybookId id, [FromQuery] string sfen)
    {
        var request = new InspectPlaybookBoardRequest { Id = id, Sfen = sfen };
        var response = await this.inspectPlaybookBoardService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    // エンジンが読み終えるまで数十秒流し続けるので、トランザクションを張らない
    [HttpPost("{id}/analysis")]
    [Auth(AuthLevel.Authenticated)]
    [ValidateModelState]
    [NoTransaction]
    public async Task<IActionResult> AnalyzePlaybookBoard(PlaybookId id, [FromBody] AnalyzePlaybookBoardRequest request)
    {
        request.Id = id;
        var events = await this.analyzePlaybookBoardService.ExecuteAsync(UserId!.Value, request);
        return new ServerSentEventsResult<AnalyzePlaybookBoardResponse>(events);
    }

    [HttpPost("{id}")]
    [Auth(AuthLevel.Authenticated)]
    [ValidateModelState]
    public async Task<ActionResult<SavePlaybookResponse>> SavePlaybook(PlaybookId id, [FromBody] SavePlaybookRequest request)
    {
        request.Id = id;
        var response = await this.savePlaybookService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpDelete("{id}/transitions/{transitionId}")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult> DeletePlaybookTransition(PlaybookId id, PlaybookBoardTransitionId transitionId)
    {
        var request = new DeletePlaybookTransitionRequest { Id = id, TransitionId = transitionId };
        await this.deletePlaybookTransitionService.ExecuteAsync(UserId!.Value, request);
        return NoContent();
    }

    [HttpPut("{id}/nodes")]
    [Auth(AuthLevel.Authenticated)]
    [ValidateModelState]
    public async Task<ActionResult<UpdatePlaybookNodeResponse>> UpdatePlaybookNode(PlaybookId id, [FromBody] UpdatePlaybookNodeRequest request)
    {
        request.Id = id;
        var response = await this.updatePlaybookNodeService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpDelete("{id}/nodes/{nodeId}")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult> DeletePlaybookNode(PlaybookId id, PlaybookNodeId nodeId)
    {
        var request = new DeletePlaybookNodeRequest { Id = id, NodeId = nodeId };
        await this.deletePlaybookNodeService.ExecuteAsync(UserId!.Value, request);
        return NoContent();
    }

    [HttpPost("{id}/nodes/{nodeId}/unlink")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult<UnlinkPlaybookNodeResponse>> UnlinkPlaybookNode(PlaybookId id, PlaybookNodeId nodeId)
    {
        var request = new UnlinkPlaybookNodeRequest { Id = id, NodeId = nodeId };
        var response = await this.unlinkPlaybookNodeService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpPost("{id}/nodes/merge")]
    [Auth(AuthLevel.Authenticated)]
    [ValidateModelState]
    public async Task<ActionResult<MergePlaybookNodesResponse>> MergePlaybookNodes(PlaybookId id, [FromBody] MergePlaybookNodesRequest request)
    {
        request.Id = id;
        var response = await this.mergePlaybookNodesService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpPost("{id}/boards/{boardId}/split")]
    [Auth(AuthLevel.Authenticated)]
    public async Task<ActionResult<SplitPlaybookBoardResponse>> SplitPlaybookBoard(PlaybookId id, PlaybookBoardId boardId)
    {
        var request = new SplitPlaybookBoardRequest { Id = id, BoardId = boardId };
        var response = await this.splitPlaybookBoardService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }

    [HttpPut("{id}/transitions/{transitionId}")]
    [Auth(AuthLevel.Authenticated)]
    [ValidateModelState]
    public async Task<ActionResult<UpdatePlaybookTransitionResponse>> UpdatePlaybookTransition(PlaybookId id, PlaybookBoardTransitionId transitionId, [FromBody] UpdatePlaybookTransitionRequest request)
    {
        request.Id = id;
        request.TransitionId = transitionId;
        var response = await this.updatePlaybookTransitionService.ExecuteAsync(UserId!.Value, request);
        return Ok(response);
    }
}
