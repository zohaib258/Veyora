import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { createSuccessResponse, ApiResponse } from '@veyora/contracts';

@Controller('api/v1')
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('health')
  getHealth(): ApiResponse<ReturnType<AppService['getHealth']>> {
    const data = this.appService.getHealth();
    return createSuccessResponse(data, 'Veyora Modular Monolith API is healthy');
  }
}
