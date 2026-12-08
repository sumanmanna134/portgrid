import { Controller, Get, Post, Delete, Query, Param, Body } from '@nestjs/common';
import { CanvasService } from './canvas.service';

@Controller('api/canvas')
export class CanvasController {
  constructor(private readonly canvasService: CanvasService) {}

  @Get('topology')
  getTopology(@Query('workspaceId') workspaceId: string) {
    return this.canvasService.discoverTopology(workspaceId);
  }

  @Post('topology/confirm')
  confirmEdge(@Body() body: { workspaceId: string; fromServiceId: string; toServiceId: string; wireType?: string }) {
    this.canvasService.confirmEdge(body.workspaceId, body.fromServiceId, body.toServiceId, body.wireType || 'tcp');
    return { success: true };
  }

  @Post('topology/reject')
  rejectEdge(@Body() body: { workspaceId: string; fromServiceId: string; toServiceId: string }) {
    this.canvasService.rejectEdge(body.workspaceId, body.fromServiceId, body.toServiceId);
    return { success: true };
  }

  @Get('templates')
  getTemplates(@Query('workspaceId') workspaceId?: string) {
    return this.canvasService.getTemplates(workspaceId);
  }

  @Post('templates')
  saveTemplate(@Body() body: any) {
    return this.canvasService.saveTemplate(body);
  }

  @Delete('templates/:id')
  deleteTemplate(@Param('id') id: string) {
    return this.canvasService.deleteTemplate(id);
  }
}
