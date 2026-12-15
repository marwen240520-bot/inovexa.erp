import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SequenceService } from '../../common/sequences/sequence.service';
import { DocumentsModule } from '../documents/documents.module';
import { PermissionsService } from '../auth/permissions.service';
import { StockModule } from '../stock/stock.module';
import { SectorToolsService } from './sector-modules.tools.service';
import { ManufacturingService } from './manufacturing.service';
import { SectorRecordLine } from './entities/sector-record-line.entity';
import { SectorRecord } from './entities/sector-record.entity';
import { SectorRecordEvent } from './entities/sector-record-event.entity';
import { SectorModulesController } from './sector-modules.controller';
import { SectorModulesService } from './sector-modules.service';

@Module({
  imports: [TypeOrmModule.forFeature([SectorRecord, SectorRecordEvent, SectorRecordLine]), DocumentsModule, StockModule],
  controllers: [SectorModulesController],
  providers: [SectorModulesService, ManufacturingService, SectorToolsService, SequenceService, PermissionsService],
})
export class SectorModulesModule {}
