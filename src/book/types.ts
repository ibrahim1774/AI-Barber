export type ManualHandles = { cashapp?: string; venmo?: string; zelle?: string; paypal?: string };
export type ManualMethod = keyof ManualHandles;

export type Shop = {
  slug: string;
  name: string;
  timezone: string;
  address: string | null;
  phone: string | null;
  accent: string | null;
  cancelCutoffMin: number;
  pay: { inShop: boolean; card: boolean; manual: ManualHandles };
};
export type Service = {
  id: string;
  name: string;
  priceCents: number | null;
  durationMin: number;
  description: string | null;
  photoUrl: string | null;
  depositCents: number;
  /** The shop requires card payment for this service (absent from an older server). */
  cardOnly?: boolean;
  /** Only these barbers are card-required (their own prices differ); omitted when none or when cardOnly is true. */
  cardOnlyMemberIds?: string[];
  /** No barber overrides this service's price, so priceCents is what every booking pays. Absent = unknown. */
  uniformPrice?: boolean;
};
export type Member = {
  id: string;
  name: string;
  photoUrl: string | null;
  bio: string | null;
  serviceIds: string[] | null;
};
import type { SiteInfo } from '../site/site';
export type { SiteInfo };

/** site: the shop's own site and look, when its site has the /book and /shop pages. */
export type ShopResponse =
  | { paused: false; shop: Shop; services: Service[]; members: Member[]; site?: SiteInfo }
  | { paused: true; shop: { name: string }; site?: SiteInfo };

export type Slot = { start: string; memberId: string };
export type PayChoice = 'shop' | 'manual' | 'card';

export type BookedAppointment = {
  id: string;
  start: string;
  end: string;
  serviceName: string;
  memberName: string;
  priceCents: number | null;
  depositCents: number;
  manageUrl: string;
};
export type CreateResponse = { appointment: BookedAppointment; checkoutUrl?: string };

export type ManageAppointment = {
  id: string;
  serviceId?: string | null;
  memberId?: string;
  start: string;
  end: string;
  status: string;
  serviceName: string;
  memberName: string;
  priceCents: number | null;
  amountPaidCents: number;
  /** Absent from an older server. */
  amountRefundedCents?: number;
  paymentStatus: string;
  shop: { name: string; slug: string; address: string | null; phone: string | null; timezone: string };
  /** Server-computed "your deposit was kept" sentence for a late cancel; absent/null = say nothing. */
  keptNote?: string | null;
  /** H156: a cancel refund still owed that is being retried. Absent from an older server or with the switch off. */
  refundPendingCents?: number;
};
/** POST /api/book/manage { action: 'cancel' }. refundedCents (H53): what this cancel refunded; absent from an older server or with the switch off. */
export type CancelAnswer = { appointment: ManageAppointment; refundedCents?: number };

export type ManageResponse = {
  appointment: ManageAppointment;
  canCancel: boolean;
  canReschedule: boolean;
  refundCentsIfCancelled: number;
  /** H155: an unpaid card booking that can go back to its payment page (POST action 'pay'). Absent from an older server or with the switch off. */
  canPay?: boolean;
  /** H46: the booking's barber can no longer take a new time, so the page says to call the shop. Absent from an older server or with the switch off. */
  rescheduleUnavailable?: boolean;
  /** H53: the cancel answer carries refundedCents, and the page reads the booking again as its cancel step opens. Absent from an older server or with the switch off. */
  cancelAnswer?: boolean;
  site?: SiteInfo;
};
