import { Module } from '@nestjs/common';
import { MetricsCollectorService } from './metrics-collector.service';
import { DockerModule } from '../docker/docker.module';

@Module({
  imports: [DockerModule],
  providers: [MetricsCollectorService],
  exports: [MetricsCollectorService],
})
export class MetricsModule {}
