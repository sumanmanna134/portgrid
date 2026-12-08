import { Controller, Get, Post, Body, Param, Query, BadRequestException } from '@nestjs/common';
import { IamService, IamPolicyDocument } from './iam.service';

@Controller('iam')
export class IamController {
  constructor(private readonly iamService: IamService) {}

  @Get('policies/:principal')
  getPolicy(@Param('principal') principal: string) {
    const policy = this.iamService.getPolicy(principal);
    if (!policy) {
      throw new BadRequestException(`No policy found for principal ${principal}`);
    }
    return policy;
  }

  @Post('policies/:principal')
  updatePolicy(
    @Param('principal') principal: string,
    @Body() policyDoc: IamPolicyDocument,
  ) {
    try {
      this.iamService.setPolicy(principal, policyDoc);
      return { success: true, principal, message: 'Policy saved successfully' };
    } catch (e: any) {
      throw new BadRequestException(e.message);
    }
  }

  @Post('evaluate')
  evaluate(
    @Body()
    body: {
      principal: string;
      action: string;
      resource: string;
      engine?: 'local' | 'cloud';
    },
  ) {
    if (!body.principal || !body.action || !body.resource) {
      throw new BadRequestException('principal, action, and resource are required');
    }
    return this.iamService.evaluate(
      body.principal,
      body.action,
      body.resource,
      body.engine || 'local',
    );
  }
}
