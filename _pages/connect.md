---
layout: page
title: Connect
permalink: /connect/
description: Connect with Karan Ratra about distributed systems, fulfillment architecture, engineering leadership, and technical collaboration.
page_eyebrow: Start a conversation
appointment_schedule_url: https://calendar.google.com/calendar/appointments/schedules/AcZssZ3Fed7WMt8MOnmic4df44cuJQkKkWEgtw6EQjSoXyuw41MxCXxxKv1Ex9WiwlkdyHqHke_DqG4s?gv=true
---

<section class="connect-intro">
  <p class="connect-lead">I welcome thoughtful conversations about enterprise fulfillment, distributed platforms, engineering leadership, research, and community initiatives.</p>
</section>

<div class="connect-grid">
  <a class="connect-card" href="mailto:{{ site.email | encode_email }}">
    <span class="connect-card__icon" aria-hidden="true"><i class="fas fa-envelope"></i></span>
    <span class="connect-card__copy"><strong>Email me</strong><small>Best for a direct conversation or collaboration</small></span>
    <span class="connect-card__action" aria-hidden="true">Write an email →</span>
  </a>
  <a class="connect-card" href="https://www.linkedin.com/in/{{ site.linkedin_username }}" target="_blank" rel="noopener noreferrer">
    <span class="connect-card__icon" aria-hidden="true"><i class="fab fa-linkedin-in"></i></span>
    <span class="connect-card__copy"><strong>Connect on LinkedIn</strong><small>Follow my work and send a professional message</small></span>
    <span class="connect-card__action" aria-hidden="true">Open LinkedIn ↗</span>
  </a>
  <a class="connect-card" href="{{ '/resume/' | relative_url }}">
    <span class="connect-card__icon" aria-hidden="true"><i class="fas fa-file-alt"></i></span>
    <span class="connect-card__copy"><strong>Review my experience</strong><small>Explore my leadership, architecture, and delivery background</small></span>
    <span class="connect-card__action" aria-hidden="true">View résumé →</span>
  </a>
</div>

<section class="connect-topics">
  <p class="section-kicker">Good reasons to reach out</p>
  <ul>
    <li>Enterprise architecture and distributed systems</li>
    <li>Global fulfillment and retail platform strategy</li>
    <li>Engineering leadership and organizational scaling</li>
    <li>Research, speaking, reviewing, or community collaboration</li>
  </ul>
</section>

<section class="connect-scheduling" aria-labelledby="connect-scheduling-title">
  <div class="connect-scheduling__content">
    <p class="section-kicker">Schedule a conversation</p>
    <h2 id="connect-scheduling-title">Choose a convenient time to connect</h2>
    <p class="connect-scheduling__description">Book a focused conversation directly from my live calendar. You will receive a confirmation and Google Meet link as soon as you schedule.</p>

    <ul class="connect-scheduling__details" aria-label="Appointment details">
      <li><i class="far fa-clock" aria-hidden="true"></i><span><strong>30 minutes</strong><small>Focused conversation</small></span></li>
      <li><i class="fas fa-video" aria-hidden="true"></i><span><strong>Google Meet</strong><small>Link sent automatically</small></span></li>
      <li><i class="fas fa-globe-americas" aria-hidden="true"></i><span><strong>Your time zone</strong><small>Calendar adjusts locally</small></span></li>
    </ul>
  </div>

  <div class="connect-scheduling__action">
    <span class="connect-scheduling__action-label">Ready when you are</span>
    <button class="connect-scheduling__button" type="button" data-booking-open aria-haspopup="dialog" aria-controls="calendar-booking-dialog">
      <span>View available times</span>
      <i class="fas fa-arrow-right" aria-hidden="true"></i>
    </button>
    <p class="connect-scheduling__helper"><i class="fas fa-lock" aria-hidden="true"></i> Secure scheduling through Google Calendar</p>
    <a class="connect-scheduling__fallback" href="{{ page.appointment_schedule_url }}" target="_blank" rel="noopener noreferrer">Prefer a new tab? Open Google Calendar <span aria-hidden="true">↗</span></a>
  </div>
</section>

<div class="booking-dialog" id="calendar-booking-dialog" role="dialog" aria-modal="true" aria-hidden="true" aria-labelledby="calendar-booking-title" data-booking-dialog>
  <div class="booking-dialog__panel" role="document" tabindex="-1" data-booking-panel data-lenis-prevent>
    <header class="booking-dialog__header">
      <div class="booking-dialog__identity">
        <span class="booking-dialog__icon" aria-hidden="true"><i class="far fa-calendar-check"></i></span>
        <div>
          <p class="booking-dialog__eyebrow">Karan Ratra · Appointment schedule</p>
          <h2 id="calendar-booking-title">Choose a time to connect</h2>
          <p>30 minutes <span aria-hidden="true">·</span> Google Meet <span aria-hidden="true">·</span> Times shown in your local time zone</p>
        </div>
      </div>
      <div class="booking-dialog__controls">
        <a href="{{ page.appointment_schedule_url }}" target="_blank" rel="noopener noreferrer" class="booking-dialog__external">Open in new tab <span aria-hidden="true">↗</span></a>
        <button type="button" class="booking-dialog__close" data-booking-close aria-label="Close appointment scheduling">
          <i class="fas fa-times" aria-hidden="true"></i><span>Close</span>
        </button>
      </div>
    </header>

    <div class="booking-dialog__body">
      <div class="booking-dialog__loading" data-booking-loading role="status" aria-live="polite">
        <span class="booking-dialog__spinner" aria-hidden="true"></span>
        <strong>Loading live availability</strong>
        <span>This usually takes just a moment.</span>
      </div>
      <iframe
        class="booking-dialog__frame"
        data-booking-frame
        data-src="{{ page.appointment_schedule_url }}"
        title="Karan Ratra appointment availability"
        referrerpolicy="strict-origin-when-cross-origin"
      ></iframe>
    </div>

    <footer class="booking-dialog__footer">
      <p><i class="fas fa-shield-alt" aria-hidden="true"></i> Booking and confirmation are securely handled by Google Calendar.</p>
      <a href="{{ page.appointment_schedule_url }}" target="_blank" rel="noopener noreferrer">Having trouble? Open the booking page directly <span aria-hidden="true">↗</span></a>
    </footer>
  </div>
</div>

<script src="{{ '/assets/js/calendar_booking.js' | relative_url }}" defer></script>
