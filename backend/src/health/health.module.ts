import { Global, Module } from '@nestjs/common';
import { HealthIntelligenceService } from './health-intelligence.service';

@Global()
@Module({
  providers: [HealthIntelligenceService],
  exports: [HealthIntelligenceService],
})
export class HealthModule {}
