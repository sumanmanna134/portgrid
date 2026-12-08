import { Controller, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { EventsService, SseMessage } from './events.service';

@Controller('api')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Sse('events')
  streamEvents(): Observable<SseMessage> {
    return this.eventsService.getEventStream();
  }
}
