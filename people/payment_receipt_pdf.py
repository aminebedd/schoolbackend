"""Payment receipt for a small thermal roll printer.

Reuses the Arabic handling from invoice_pdf.py (_ensure_font + _ar). Unlike the
A4 invoice this is monochrome and narrow: thermal heads print 1-bit black, so
colour and fills are deliberately avoided.
"""
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas as pdf_canvas

from .invoice_pdf import _ensure_font, _ar

# 80mm roll is the common POS width. For a 58mm printer set this to 58.
ROLL_WIDTH_MM = 80
MARGIN_MM = 4


def _fmt_amount(value):
    """Latin digits with thousands separators, as Algerian users expect."""
    return f'{value:,.2f}'


def generate_payment_receipt_pdf(payment_id: int) -> bytes:
    from django.db.models import Sum
    from classes.models import Schedule
    from .models import Payment, StudentPlan, StudentPlanStatus

    _ensure_font()
    # Re-read after registration: _ensure_font() rebinds the module-level names.
    from .invoice_pdf import _MAIN_FONT as f, _BOLD_FONT as fb

    payment = (
        Payment.objects
        .select_related('student', 'created_by')
        .get(pk=payment_id)
    )
    student = payment.student
    paid_date = payment.paid_at.date()

    # Cumulative as of THIS payment, so a reprint keeps showing the same figures.
    cumulative = (
        Payment.objects
        .filter(student=student)
        .filter(paid_at__lt=payment.paid_at)
        .aggregate(t=Sum('amount'))['t'] or 0
    ) + payment.amount

    total_owed = student.total_owed
    remaining = total_owed - cumulative

    sessions = list(
        Schedule.objects
        .filter(class_ref__students=student, day_of_week=paid_date.weekday())
        .exclude(cancellations__date=paid_date)
        .select_related('class_ref__speciality')
        .order_by('start_time')
    )

    remaining_sessions = (
        StudentPlan.objects
        .filter(student=student, status=StudentPlanStatus.ACTIVE)
        .aggregate(t=Sum('remaining_sessions'))['t'] or 0
    )

    # ── Page geometry ────────────────────────────────────────────────────────
    W = ROLL_WIDTH_MM * mm
    mg = MARGIN_MM * mm
    cw = W - 2 * mg
    right = W - mg

    # Roll height grows with the session list.
    H = (78 + 6 * max(len(sessions), 1)) * mm

    buf = BytesIO()
    c = pdf_canvas.Canvas(buf, pagesize=(W, H))
    c.setFillColor(colors.black)
    c.setStrokeColor(colors.black)

    y = H - 6 * mm

    def line(dy=3 * mm):
        nonlocal y
        y -= dy

    def rule():
        nonlocal y
        c.setLineWidth(0.5)
        c.line(mg, y, right, y)
        y -= 3 * mm

    def row(label, value, bold=False):
        """Arabic label on the right, Latin-digit amount on the left (RTL layout)."""
        nonlocal y
        c.setFont(fb if bold else f, 8.5 if bold else 8)
        c.drawRightString(right, y, _ar(label))
        c.drawString(mg, y, value)
        y -= 4.5 * mm

    # ── Header ───────────────────────────────────────────────────────────────
    c.setFont(fb, 11)
    c.drawCentredString(W / 2, y, _ar('مدرسة التميّز'))
    line(4.5 * mm)
    c.setFont(f, 7.5)
    c.drawCentredString(W / 2, y, _ar('إيصال دفع'))
    line(4 * mm)
    rule()

    # ── Receipt meta ─────────────────────────────────────────────────────────
    c.setFont(f, 7.5)
    c.drawRightString(right, y, _ar('رقم الإيصال'))
    c.drawString(mg, y, payment.receipt_number)
    y -= 4 * mm

    c.drawRightString(right, y, _ar('التاريخ'))
    c.drawString(mg, y, payment.paid_at.strftime('%Y-%m-%d  %H:%M'))
    y -= 4 * mm

    c.drawRightString(right, y, _ar('التلميذ'))
    c.setFont(fb, 8)
    c.drawString(mg, y, _ar(student.full_name))
    y -= 4 * mm

    c.setFont(f, 7.5)
    c.drawRightString(right, y, _ar('طريقة الدفع'))
    method_ar = {'CASH': 'نقدًا', 'TRANSFER': 'تحويل بنكي', 'CHEQUE': 'شيك'}.get(payment.method, payment.method)
    c.drawString(mg, y, _ar(method_ar))
    y -= 3.5 * mm
    rule()

    # ── Amounts ──────────────────────────────────────────────────────────────
    row('المبلغ الإجمالي', _fmt_amount(total_owed))
    row('المبلغ المدفوع', _fmt_amount(payment.amount), bold=True)
    row('إجمالي ما تم دفعه', _fmt_amount(cumulative))
    row('المبلغ المتبقي', _fmt_amount(remaining), bold=True)
    rule()

    # ── Sessions on the payment date ─────────────────────────────────────────
    c.setFont(fb, 8)
    c.drawRightString(right, y, _ar('حصص اليوم'))
    y -= 4.5 * mm

    c.setFont(f, 7.5)
    if sessions:
        for s in sessions:
            subject = s.class_ref.speciality.name if s.class_ref.speciality else s.class_ref.name
            c.drawRightString(right, y, _ar(subject))
            c.drawString(mg, y, f'{s.start_time:%H:%M}-{s.end_time:%H:%M}')
            y -= 4 * mm
    else:
        c.drawRightString(right, y, _ar('لا توجد حصص في هذا اليوم'))
        y -= 4 * mm

    rule()

    c.setFont(f, 8)
    c.drawRightString(right, y, _ar('عدد الحصص المتبقية'))
    c.drawString(mg, y, str(remaining_sessions))
    y -= 5 * mm

    # ── Footer ───────────────────────────────────────────────────────────────
    rule()
    c.setFont(f, 7)
    c.drawCentredString(W / 2, y, _ar('شكرًا لثقتكم'))

    c.save()
    return buf.getvalue()
