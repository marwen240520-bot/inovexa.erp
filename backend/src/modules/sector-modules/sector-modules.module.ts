import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SequenceService } from '../../common/sequences/sequence.service';
import { DocumentsModule } from '../documents/documents.module';
import { PermissionsService } from '../auth/permissions.service';
import { SectorRecord } from './entities/sector-record.entity';
import { SectorRecordEvent } from './entities/sector-record-event.entity';
import { SectorModulesController } from './sector-modules.controller';
import { SectorModulesService } from './sector-modules.service';

@Module({
  imports: [TypeOrmModule.forFeature([SectorRecord, SectorRecordEvent]), DocumentsModule],
  controllers: [SectorModulesController],
  providers: [SectorModulesService, SequenceService, PermissionsService],
})
export class SectorModulesModule {}
