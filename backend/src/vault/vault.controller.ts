import { Controller, Get, Post, Put, Delete, Body, Param, Query, Res, BadRequestException } from '@nestjs/common';
import { Response } from 'express';
import { VaultService } from './vault.service';

@Controller('api/vault')
export class VaultController {
  constructor(private readonly vaultService: VaultService) {}

  @Get('status')
  getStatus() {
    return {
      keyFingerprint: this.vaultService.getKeyFingerprint(),
      algorithm: 'AES-256-GCM',
      enclaveStatus: 'Hardware Protected',
    };
  }

  @Get('folders')
  listFolders(
    @Query('workspaceId') workspaceId?: string,
    @Query('projectId') projectId?: string,
  ) {
    if (!projectId || !projectId.trim()) {
      return [];
    }
    return this.vaultService.listFolders(workspaceId || 'personal', projectId.trim());
  }

  @Post('folders')
  createFolder(
    @Body() body: { workspaceId?: string; projectId: string; path: string; name?: string },
  ) {
    if (!body.projectId || !body.projectId.trim()) {
      throw new BadRequestException('projectId is required');
    }
    if (!body.path || !body.path.trim()) {
      throw new BadRequestException('path is required');
    }
    return this.vaultService.createFolder(body.workspaceId || 'personal', body.projectId.trim(), body.path, {
      name: body.name,
    });
  }

  @Delete('folders')
  deleteFolder(
    @Query('workspaceId') workspaceId?: string,
    @Query('projectId') projectId?: string,
    @Query('path') folderPath?: string,
  ) {
    if (!projectId || !projectId.trim()) {
      throw new BadRequestException('projectId query parameter is required');
    }
    if (!folderPath || !folderPath.trim()) {
      throw new BadRequestException('path query parameter is required');
    }
    return this.vaultService.deleteFolder(workspaceId || 'personal', projectId.trim(), folderPath);
  }

  @Get('secrets')
  listSecrets(
    @Query('workspaceId') workspaceId?: string,
    @Query('projectId') projectId?: string,
    @Query('folder') folder?: string,
  ) {
    if (!projectId || !projectId.trim()) {
      return [];
    }
    return this.vaultService.listSecrets(workspaceId || 'personal', projectId.trim(), folder);
  }

  @Get('secrets/:key/reveal')
  revealSecret(
    @Param('key') key: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('projectId') projectId?: string,
    @Query('folder') folder?: string,
  ) {
    if (!projectId || !projectId.trim()) {
      throw new BadRequestException('projectId query parameter is required');
    }
    return this.vaultService.revealSecret(workspaceId || 'personal', projectId.trim(), key, folder || '');
  }

  @Post('secrets')
  addSecret(
    @Body() body: { key: string; value: string; scope?: string; folder?: string; workspaceId?: string; projectId?: string },
  ) {
    if (!body.key || body.value === undefined) {
      throw new BadRequestException('key and value are required');
    }
    if (!body.projectId || !body.projectId.trim()) {
      throw new BadRequestException('projectId is required');
    }
    return this.vaultService.addSecret(
      body.workspaceId || 'personal',
      body.projectId.trim(),
      body.key,
      String(body.value),
      body.scope || '*',
      body.folder || '',
    );
  }

  @Put('secrets/:key')
  updateSecret(
    @Param('key') originalKey: string,
    @Body()
    body: {
      workspaceId?: string;
      projectId: string;
      originalFolder?: string;
      key?: string;
      value?: string;
      scope?: string;
      folder?: string;
    },
  ) {
    if (!body.projectId || !body.projectId.trim()) {
      throw new BadRequestException('projectId is required');
    }
    return this.vaultService.updateSecret(
      body.workspaceId || 'personal',
      body.projectId.trim(),
      originalKey,
      body.originalFolder || '',
      {
        key: body.key,
        value: body.value,
        scope: body.scope,
        folder: body.folder,
      },
    );
  }

  @Delete('secrets/:key')
  deleteSecret(
    @Param('key') key: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('projectId') projectId?: string,
    @Query('folder') folder?: string,
  ) {
    if (!projectId || !projectId.trim()) {
      throw new BadRequestException('projectId query parameter is required');
    }
    return this.vaultService.deleteSecret(workspaceId || 'personal', projectId.trim(), key, folder || '');
  }

  @Get('export')
  exportEnv(
    @Res() res: Response,
    @Query('workspaceId') workspaceId?: string,
    @Query('projectId') projectId?: string,
    @Query('folder') folder?: string,
    @Query('format') format?: string,
  ) {
    if (!projectId || !projectId.trim()) {
      throw new BadRequestException('projectId query parameter is required');
    }
    const result = this.vaultService.exportEnv(workspaceId || 'personal', projectId.trim(), folder);
    if (format === 'raw') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      return res.send(result.content);
    }
    return res.json(result);
  }

  @Post('rotate')
  rotateMasterKey() {
    return this.vaultService.rotateMasterKey();
  }
}
