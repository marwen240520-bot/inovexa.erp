import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Throttle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  /**
   * Contrôle de santé pour l'hébergeur et la surveillance : 200 quand l'API répond ET que la base de données est joignable,
   * 503 sinon. Sans connexion ; ne renvoie aucune donnée de client ni aucun détail technique.
   */
  @Get('health')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async health() {
    try {
      await this.ds.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException({ status: 'unavailable', database: 'unreachable' });
    }
    return { status: 'ok', database: 'ok', time: new Date().toISOString() };
  }
}
