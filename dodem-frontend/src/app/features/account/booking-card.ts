import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Booking } from '../../core/models/api.models';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { BadgeComponent } from '../../shared/components/ui';
import { IconComponent } from '../../shared/components/icon';

@Component({
  selector: 'dd-booking-card',
  imports: [DatePipe, RouterLink, MoneyPipe, BadgeComponent, IconComponent],
  template: `<a class="c" [routerLink]="['/account/bookings', booking().id]">
    <div class="img" [style.background-image]="booking().eventBanner ? 'url(' + booking().eventBanner + ')' : 'none'"></div>
    <div class="b"><div class="t"><h3>{{ booking().eventTitle }}</h3><dd-badge [value]="booking().status"/></div>
      <p><dd-icon name="calendar" [size]="14"/> {{ booking().eventStart | date:'EEE, MMM d, y · h:mm a' }}</p>
      @if (booking().eventLocation) {<p><dd-icon name="pin" [size]="14"/> {{ booking().eventLocation }}</p>}
      <p class="f"><span>{{ booking().ticketCount }} ticket{{ booking().ticketCount===1?'':'s' }} · {{ booking().reference }}</span><strong>{{ booking().totalAmount | money:booking().currency }}</strong></p></div></a>`,
  styles: [`.c{display:flex;background:var(--dd-surface);border-radius:16px;overflow:hidden;box-shadow:var(--dd-shadow);min-width:0}.c:hover{box-shadow:0 8px 24px rgba(23,24,45,.1)}
    .img{width:110px;flex:none;background:linear-gradient(135deg,#f47b32,#17182d) center/cover}.b{padding:14px 16px;flex:1;min-width:0}
    .t{display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:6px}h3{font-size:15px}
    p{display:flex;gap:6px;align-items:center;color:var(--dd-text-muted);font-size:12.5px;margin:3px 0}.f{justify-content:space-between;margin-top:8px;flex-wrap:wrap}.f strong{color:var(--dd-text)}
    @media(max-width:420px){.img{width:70px}}`],
})
export class BookingCardComponent { booking = input.required<Booking>(); }
