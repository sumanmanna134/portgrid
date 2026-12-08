import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { EventsModule } from './events/events.module';
import { HealthModule } from './health/health.module';
import { CatalogModule } from './catalog/catalog.module';
import { VaultModule } from './vault/vault.module';
import { DockerModule } from './docker/docker.module';
import { MetricsModule } from './metrics/metrics.module';
import { ServicesModule } from './services/services.module';
import { AuditModule } from './audit/audit.module';
import { GovernanceModule } from './governance/governance.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    EventsModule,
    HealthModule,
    CatalogModule,
    VaultModule,
    DockerModule,
    MetricsModule,
    ServicesModule,
    AuditModule,
    GovernanceModule,
  ],
})
export class AppModule {}
