import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
} from '@nestjs/common';
import { ServicesService, InstallServiceOptions } from './services.service';
import { CatalogService } from '../catalog/catalog.service';
import { ServiceBlueprint } from '../catalog/blueprint.interface';

@Controller('api')
export class ServicesController {
  constructor(
    private readonly servicesService: ServicesService,
    private readonly catalogService: CatalogService,
  ) {}

  @Get('catalog')
  getCatalog() {
    return this.catalogService.getAllBlueprints();
  }

  @Post('catalog/custom')
  createCustomBlueprint(@Body() blueprint: ServiceBlueprint) {
    return this.catalogService.createCustomBlueprint(blueprint);
  }

  @Put('catalog/custom/:id')
  updateCustomBlueprint(
    @Param('id') id: string,
    @Body() blueprint: Partial<ServiceBlueprint>,
  ) {
    return this.catalogService.updateCustomBlueprint(id, blueprint);
  }

  @Delete('catalog/custom/:id')
  deleteCustomBlueprint(@Param('id') id: string) {
    this.catalogService.deleteCustomBlueprint(id);
    return { success: true, message: `Deleted custom blueprint '${id}'` };
  }

  @Get('services')
  getAllServices(
    @Query('workspaceId') workspaceId?: string,
    @Query('projectId') projectId?: string,
    @Query('all') all?: string,
  ) {
    if (all === 'true') {
      return this.servicesService.getAllInstances(undefined, projectId);
    }
    const targetWs = (workspaceId && workspaceId.trim()) ? workspaceId.trim() : 'personal';
    return this.servicesService.getAllInstances(targetWs, projectId);
  }

  @Get('services/pull-progress')
  getPullProgress() {
    return this.servicesService.getPullProgress();
  }

  @Get('services/:id/env')
  getServiceEnv(@Param('id') id: string) {
    return this.servicesService.getServiceEnv(id);
  }

  @Get('services/:id')
  getService(@Param('id') id: string) {
    return this.servicesService.getInstanceById(id);
  }

  @Post('services/install')
  installService(@Body() dto: InstallServiceOptions | { blueprintId: string; workspaceId?: string }) {
    return this.servicesService.install(dto);
  }

  @Post('services/deploy-stack')
  deployStack(@Body() body: { nodes: any[]; connections: any[]; workspaceId?: string; projectId?: string; projectName?: string }) {
    return this.servicesService.deployStack(body);
  }

  @Post('services/project/:projectId/start')
  startProject(@Param('projectId') projectId: string, @Query('workspaceId') workspaceId?: string) {
    return this.servicesService.startProject(projectId, workspaceId);
  }

  @Post('services/project/:projectId/stop')
  stopProject(@Param('projectId') projectId: string, @Query('workspaceId') workspaceId?: string) {
    return this.servicesService.stopProject(projectId, workspaceId);
  }

  @Delete('services/project/:projectId')
  deleteProject(
    @Param('projectId') projectId: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('removeVolumes') removeVolumes?: string,
    @Query('force') force?: string,
  ) {
    const shouldRemoveVolumes = removeVolumes !== 'false';
    const isForce = force !== 'false'; // default to force=true
    return this.servicesService.deleteProject(projectId, workspaceId, shouldRemoveVolumes, isForce);
  }

  // =========================================================================
  // PROJECTS & PROJECT MANIFEST SYNTHESIS ENDPOINTS
  // =========================================================================

  @Get('projects')
  listProjects(@Query('workspaceId') workspaceId?: string) {
    return this.servicesService.listProjects(workspaceId || 'personal');
  }

  @Post('projects')
  createProject(
    @Body() body: { name: string; description?: string; environment?: string; workspaceId?: string },
  ) {
    return this.servicesService.createProject(body);
  }

  @Delete('projects/:projectId')
  removeProject(
    @Param('projectId') projectId: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('removeVolumes') removeVolumes?: string,
  ) {
    return this.servicesService.deleteProject(projectId, workspaceId, removeVolumes !== 'false', true);
  }

  @Get('projects/:projectId/manifests')
  getProjectManifests(
    @Param('projectId') projectId: string,
    @Query('workspaceId') workspaceId?: string,
  ) {
    return this.servicesService.getProjectManifests(projectId, workspaceId || 'personal');
  }

  @Put('projects/:projectId/manifests/:fileType')
  saveProjectManifest(
    @Param('projectId') projectId: string,
    @Param('fileType') fileType: string,
    @Body() body: { content: string; workspaceId?: string },
    @Query('workspaceId') queryWs?: string,
  ) {
    return this.servicesService.saveProjectManifest(
      projectId,
      body.workspaceId || queryWs || 'personal',
      fileType,
      body.content,
    );
  }

  @Post('projects/:projectId/manifests/reset')
  resetProjectManifest(
    @Param('projectId') projectId: string,
    @Body() body?: { fileType?: string; workspaceId?: string },
    @Query('workspaceId') queryWs?: string,
  ) {
    return this.servicesService.resetProjectManifest(
      projectId,
      body?.workspaceId || queryWs || 'personal',
      body?.fileType,
    );
  }

  @Post('projects/:projectId/manifests/deploy')
  deployFromProjectManifest(
    @Param('projectId') projectId: string,
    @Body() body: { fileType?: 'compose' | 'k8s'; content?: string; workspaceId?: string },
    @Query('workspaceId') queryWs?: string,
  ) {
    return this.servicesService.deployFromProjectManifest(
      projectId,
      body?.workspaceId || queryWs || 'personal',
      body?.fileType || 'compose',
      body?.content,
    );
  }

  @Post('projects/:projectId/compose/deploy')
  deployComposeFolder(
    @Param('projectId') projectId: string,
    @Body()
    body: {
      workspaceId?: string;
      folderName?: string;
      files: Array<{ filename: string; content: string }>;
      envVars?: Record<string, string>;
    },
    @Query('workspaceId') queryWs?: string,
  ) {
    return this.servicesService.deployComposeFiles(
      projectId,
      body?.workspaceId || queryWs || 'personal',
      body,
    );
  }

  @Post('projects/:projectId/compose/sync')
  syncComposeProject(
    @Param('projectId') projectId: string,
    @Body()
    body: {
      workspaceId?: string;
      folderName?: string;
      files?: Array<{ filename: string; content: string }>;
      envVars?: Record<string, string>;
      secretFiles?: Record<string, string>;
    },
    @Query('workspaceId') queryWs?: string,
  ) {
    return this.servicesService.syncComposeProject(
      projectId,
      body?.workspaceId || queryWs || 'personal',
      body,
    );
  }

  @Post('projects/:projectId/compose/down')
  unsyncComposeProject(
    @Param('projectId') projectId: string,
    @Body() body?: { workspaceId?: string },
    @Query('workspaceId') queryWs?: string,
  ) {
    return this.servicesService.unsyncComposeProject(
      projectId,
      body?.workspaceId || queryWs || 'personal',
    );
  }

  @Post('services/:id/start')
  startService(@Param('id') id: string) {
    return this.servicesService.start(id);
  }

  @Post('services/:id/stop')
  stopService(@Param('id') id: string) {
    return this.servicesService.stop(id);
  }

  @Delete('services/:id')
  uninstallService(
    @Param('id') id: string,
    @Query('removeVolumes') removeVolumes?: string,
    @Query('ticketId') ticketId?: string,
    @Query('force') force?: string,
  ) {
    const shouldRemoveVolumes = removeVolumes !== 'false'; // default true
    const isForce = force === 'true';
    return this.servicesService.uninstall(id, shouldRemoveVolumes, ticketId, isForce);
  }

  @Get('services/:id/metrics')
  getServiceMetrics(@Param('id') id: string) {
    return this.servicesService.getMetrics(id);
  }

  @Get('services/:id/logs')
  getServiceLogs(@Param('id') id: string) {
    return this.servicesService.getLogs(id);
  }

  @Get('services/:id/metrics/history')
  getServiceMetricsHistory(
    @Param('id') id: string,
    @Query('hours') hours?: string,
  ) {
    return this.servicesService.getMetricsHistory(id, hours ? parseInt(hours, 10) : 24);
  }

  @Get('services/:id/health-events')
  getServiceHealthEvents(@Param('id') id: string) {
    return this.servicesService.getHealthEvents(id);
  }
}
