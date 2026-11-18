/**
 * Veyora Health Controller
 * /api/v1/health       - application identity & uptime (Phase 1 contract kept)
 * /api/v1/health/live  - process liveness
 * /api/v1/health/ready - infrastructure readiness (PostgreSQL, Redis)
 */

import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse as SwaggerResponse, ApiTags } from '@nestjs/swagger';
import { createErrorResponse, createSuccessResponse } from '@veyora/contracts';
import type { Response } from 'express';
import { RequirePublic } from '../iam/decorators/auth.decorators';
import {
  HealthService,
  type ApplicationHealth,
  type ComponentHealth,
  type ReadinessReport,
} from './health.service';

@ApiTags('health')
@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @RequirePublic()
  @ApiOperation({ summary: 'Application health identity and uptime' })
  @SwaggerResponse({ status: HttpStatus.OK, description: 'Application is running' })
  getHealth() {
    const data: ApplicationHealth = this.healthService.getApplicationHealth();
    return createSuccessResponse(data, 'Veyora Modular Monolith API is healthy');
  }

  @Get('live')
  @RequirePublic()
  @ApiOperation({ summary: 'Process liveness probe' })
  @SwaggerResponse({ status: HttpStatus.OK, description: 'Process is alive' })
  getLiveness() {
    const data = this.healthService.getLiveness();
    return createSuccessResponse(data, 'Veyora API is alive');
  }

  @Get('ready')
  @RequirePublic()
  @ApiOperation({ summary: 'Infrastructure readiness probe (PostgreSQL, Redis)' })
  @SwaggerResponse({ status: HttpStatus.OK, description: 'All dependencies are up' })
  @SwaggerResponse({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    description: 'One or more dependencies are down',
  })
  async getReadiness(@Res({ passthrough: true }) res: Response) {
    const report: ReadinessReport = await this.healthService.getReadiness();

    if (report.status !== 'ok') {
      // ADR-028: degraded readiness uses the standard error envelope.
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return createErrorResponse(
        'Service Unavailable',
        `Veyora API dependencies are not ready (${report.components
          .map((c) => `${c.component}:${c.status}`)
          .join(', ')})`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const components: ComponentHealth[] = report.components;
    return createSuccessResponse(
      report,
      `Veyora API is ready (${components.map((c) => `${c.component}:${c.status}`).join(', ')})`,
    );
  }
}
