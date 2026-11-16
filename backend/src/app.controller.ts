import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get()
  health() {
    return {
      name: 'SquadGo API',
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
