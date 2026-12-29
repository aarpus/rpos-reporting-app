import type {
  CardSummaryRow,
  CashAuditRow,
  DayEndSummary,
  DepartmentSale,
  DeviceSummaryRow,
  DiscountRow,
  EmployeeClockRow,
  ExternalPaymentRow,
  GiftCardRow,
  MenuItemStockRow,
  RestaurantDayEndReport,
  ReturnVoidRow,
  RoundingRow,
  ServiceSummaryRow,
  SummaryKind,
  SummaryLine,
  TaxSummaryRow,
  TenderSummaryRow,
  TipsFeeRow,
  VoidItemRow,
} from "./restaurant-day-end-snapshot.ts";

export type RestaurantWeekDayEnd = Pick<
  RestaurantDayEndReport,
  | "summary"
  | "department_sales"
  | "service_summary"
  | "tax_summary"
  | "tender_summary"
  | "tips_fees"
  | "card_summary"
  | "device_summary"
  | "cash_audit"
  | "rounding_adjustment"
  | "external_payment"
  | "gift_card_payment"
  | "gift_card_purchase"
  | "void_items"
  | "return_void_trans"
  | "discounts"
  | "employee_clock"
  | "menu_item_stock"
>;

export type RestaurantWeekEnd = {
  batch_count: number;
  terminals: string[];
  day_end: RestaurantWeekDayEnd;
};

const zero = BigInt(0);
const two = BigInt(2);
const tenThousand = BigInt(10000);

function toCents(value: string) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return zero;
  const fraction = (match[3] ?? "").padEnd(2, "0");
  const cents = BigInt(match[2]) * BigInt(100) + BigInt(fraction);
  return match[1] === "-" ? -cents : cents;
}

function fromCents(value: bigint) {
  const negative = value < zero;
  const digits = (negative ? -value : value).toString().padStart(3, "0");
  const whole = digits.slice(0, -2);
  const fraction = digits.slice(-2);
  if (whole === "0" && fraction === "00") return "0.00";
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

function addMoney(left: string, right: string) {
  return fromCents(toCents(left) + toCents(right));
}

function divideRound(numerator: bigint, denominator: bigint) {
  if (denominator === zero) return zero;
  const negative = (numerator < zero) !== (denominator < zero);
  const n = numerator < zero ? -numerator : numerator;
  const d = denominator < zero ? -denominator : denominator;
  const quotient = (n + d / two) / d;
  return negative ? -quotient : quotient;
}

function percent(part: bigint, whole: bigint) {
  if (whole === zero) return "0.00";
  return fromCents(divideRound(part * tenThousand, whole));
}

function share(part: string, whole: string) {
  return percent(toCents(part), toCents(whole));
}

function renumber<T extends { no: number }>(rows: T[]) {
  return rows.map((row, index) => ({ ...row, no: index + 1 }));
}

function durationMinutes(value: string) {
  const match = /^(\d+):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatDuration(minutes: number) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

function combineText(values: string[]) {
  const minutes = values.map(durationMinutes);
  if (minutes.every((value) => value !== null)) {
    return formatDuration(minutes.reduce((total, value) => total + (value ?? 0), 0));
  }
  const unique = [...new Set(values)];
  return unique.length === 1 ? unique[0] : unique.join(", ");
}

function summary(rows: RestaurantDayEndReport[]): DayEndSummary {
  const names = [...new Set(rows.map((row) => row.summary.user_name).filter((name): name is string => Boolean(name)))];
  const grouped = new Map<string, { label: string; kind: SummaryKind; money: bigint; count: number; texts: string[] }>();
  for (const row of rows) {
    for (const line of row.summary.lines) {
      const current = grouped.get(line.label);
      if (!current) {
        grouped.set(line.label, {
          label: line.label,
          kind: line.kind,
          money: line.kind === "money" ? toCents(line.value) : zero,
          count: line.kind === "count" ? Number(line.value) || 0 : 0,
          texts: line.kind === "text" ? [line.value] : [],
        });
        continue;
      }
      if (current.kind !== line.kind) continue;
      if (line.kind === "money") current.money += toCents(line.value);
      if (line.kind === "count") current.count += Number(line.value) || 0;
      if (line.kind === "text") current.texts.push(line.value);
    }
  }
  const lines: SummaryLine[] = [...grouped.values()].map((line) => {
    if (line.kind === "money") return { label: line.label, kind: line.kind, value: fromCents(line.money) };
    if (line.kind === "count") return { label: line.label, kind: line.kind, value: String(line.count) };
    return { label: line.label, kind: line.kind, value: combineText(line.texts) };
  });
  return { user_name: names.length ? names.join(", ") : null, lines };
}

function departments(rows: RestaurantDayEndReport[]): DepartmentSale[] {
  const grouped = new Map<string, DepartmentSale>();
  for (const row of rows) {
    for (const item of row.department_sales) {
      const current = grouped.get(item.name);
      if (!current) {
        grouped.set(item.name, { ...item });
        continue;
      }
      current.trans += item.trans;
      current.qty = addMoney(current.qty, item.qty);
      current.amount = addMoney(current.amount, item.amount);
      current.discount = addMoney(current.discount, item.discount);
      current.subtotal = addMoney(current.subtotal, item.subtotal);
      current.tax = addMoney(current.tax, item.tax);
      current.total = addMoney(current.total, item.total);
    }
  }
  const items = [...grouped.values()];
  const discountWhole = fromCents(items.reduce((total, item) => total + (toCents(item.discount) < zero ? -toCents(item.discount) : toCents(item.discount)), zero));
  const subtotalWhole = fromCents(items.reduce((total, item) => total + toCents(item.subtotal), zero));
  return items.map((item, index) => ({
    ...item,
    no: index + 1,
    discount_pct: share(fromCents(toCents(item.discount) < zero ? -toCents(item.discount) : toCents(item.discount)), discountWhole),
    sales_pct: share(item.subtotal, subtotalWhole),
  }));
}

function services(rows: RestaurantDayEndReport[]): ServiceSummaryRow[] {
  return renumber(sumNamed(rows.flatMap((row) => row.service_summary), (item) => item.name, (current, item) => {
    current.count += item.count;
    current.amount = addMoney(current.amount, item.amount);
  }));
}

function taxes(rows: RestaurantDayEndReport[]): TaxSummaryRow[] {
  return renumber(sumNamed(rows.flatMap((row) => row.tax_summary), (item) => item.name, (current, item) => {
    current.taxable = addMoney(current.taxable, item.taxable);
    current.tax = addMoney(current.tax, item.tax);
  }));
}

function tenders(rows: RestaurantDayEndReport[]): TenderSummaryRow[] {
  return renumber(sumNamed(rows.flatMap((row) => row.tender_summary), (item) => item.name, (current, item) => {
    current.count += item.count;
    current.sale = addMoney(current.sale, item.sale);
    current.return = addMoney(current.return, item.return);
    current.void = addMoney(current.void, item.void);
    current.net = addMoney(current.net, item.net);
  }));
}

function tips(rows: RestaurantDayEndReport[]): TipsFeeRow[] {
  return renumber(sumNamed(rows.flatMap((row) => row.tips_fees), (item) => item.name, (current, item) => {
    current.count += item.count;
    current.amount = addMoney(current.amount, item.amount);
  }));
}

function cards(rows: RestaurantDayEndReport[]): CardSummaryRow[] {
  return renumber(sumNamed(rows.flatMap((row) => row.card_summary), (item) => item.name, (current, item) => {
    current.count += item.count;
    current.sale = addMoney(current.sale, item.sale);
    current.tip = addMoney(current.tip, item.tip);
    current.total = addMoney(current.total, item.total);
  }));
}

function devices(rows: RestaurantDayEndReport[]): DeviceSummaryRow[] {
  return renumber(sumNamed(rows.flatMap((row) => row.device_summary), (item) => item.name, (current, item) => {
    current.count += item.count;
    current.card_amount = addMoney(current.card_amount, item.card_amount);
    current.surcharge = addMoney(current.surcharge, item.surcharge);
    current.total = addMoney(current.total, item.total);
  }));
}

function externalPayments(rows: RestaurantDayEndReport[]): ExternalPaymentRow[] {
  return renumber(sumNamed(rows.flatMap((row) => row.external_payment), (item) => item.type, (current, item) => {
    current.count += item.count;
    current.amount = addMoney(current.amount, item.amount);
  }));
}

function giftCards(rows: RestaurantDayEndReport[], key: "gift_card_payment" | "gift_card_purchase"): GiftCardRow[] {
  return renumber(sumNamed(rows.flatMap((row) => row[key]), (item) => item.name, (current, item) => {
    current.count += item.count;
    current.amount = addMoney(current.amount, item.amount);
  }));
}

function rounding(rows: RestaurantDayEndReport[]): RoundingRow[] {
  const grouped = new Map<string, { base: string; amount: bigint; count: number | null }>();
  for (const row of rows) {
    for (const item of row.rounding_adjustment) {
      const match = /^(.*)\((\d+)\)\s*$/.exec(item.label.trim());
      const base = (match ? match[1] : item.label).trim();
      const current = grouped.get(base);
      const count = match ? Number(match[2]) : null;
      if (!current) {
        grouped.set(base, { base, amount: toCents(item.amount), count });
        continue;
      }
      current.amount += toCents(item.amount);
      if (count !== null) current.count = (current.count ?? 0) + count;
    }
  }
  return [...grouped.values()].map((item) => ({
    label: item.count === null ? item.base : `${item.base} (${item.count})`,
    amount: fromCents(item.amount),
  }));
}

function listed(rows: RestaurantDayEndReport[], key: "cash_audit"): CashAuditRow[];
function listed(rows: RestaurantDayEndReport[], key: "void_items"): VoidItemRow[];
function listed(rows: RestaurantDayEndReport[], key: "return_void_trans"): ReturnVoidRow[];
function listed(rows: RestaurantDayEndReport[], key: "discounts"): DiscountRow[];
function listed(rows: RestaurantDayEndReport[], key: "employee_clock"): EmployeeClockRow[];
function listed(rows: RestaurantDayEndReport[], key: "cash_audit" | "void_items" | "return_void_trans" | "discounts" | "employee_clock") {
  return renumber(rows.flatMap((row) => row[key] as { no: number }[]));
}

function stock(rows: RestaurantDayEndReport[]): MenuItemStockRow[] {
  const dated = rows.filter((row) => row.menu_item_stock.length);
  if (!dated.length) return [];
  const latest = dated.reduce((max, row) => (row.business_date > max ? row.business_date : max), dated[0].business_date);
  const bySku = new Map<string, MenuItemStockRow>();
  for (const row of dated) {
    if (row.business_date !== latest) continue;
    for (const item of row.menu_item_stock) bySku.set(item.sku || item.name, { ...item });
  }
  return renumber([...bySku.values()]);
}

function sumNamed<T>(rows: T[], key: (row: T) => string, merge: (current: T, row: T) => void) {
  const grouped = new Map<string, T>();
  for (const row of rows) {
    const name = key(row);
    const current = grouped.get(name);
    if (!current) {
      grouped.set(name, { ...row });
      continue;
    }
    merge(current, row);
  }
  return [...grouped.values()];
}

function terminals(rows: RestaurantDayEndReport[]) {
  const names: string[] = [];
  for (const row of rows) {
    for (const name of (row.terminal_name ?? "").split(",")) {
      const trimmed = name.trim();
      if (trimmed && !names.includes(trimmed)) names.push(trimmed);
    }
  }
  return names;
}

export function aggregateRestaurantDayEnds(rows: RestaurantDayEndReport[]): RestaurantWeekEnd {
  return {
    batch_count: rows.length,
    terminals: terminals(rows),
    day_end: {
      summary: summary(rows),
      department_sales: departments(rows),
      service_summary: services(rows),
      tax_summary: taxes(rows),
      tender_summary: tenders(rows),
      tips_fees: tips(rows),
      card_summary: cards(rows),
      device_summary: devices(rows),
      cash_audit: listed(rows, "cash_audit"),
      rounding_adjustment: rounding(rows),
      external_payment: externalPayments(rows),
      gift_card_payment: giftCards(rows, "gift_card_payment"),
      gift_card_purchase: giftCards(rows, "gift_card_purchase"),
      void_items: listed(rows, "void_items"),
      return_void_trans: listed(rows, "return_void_trans"),
      discounts: listed(rows, "discounts"),
      employee_clock: listed(rows, "employee_clock"),
      menu_item_stock: stock(rows),
    },
  };
}
