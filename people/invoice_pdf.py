"""
Invoice PDF generator using reportlab.
Supports Arabic text via arabic_reshaper + python-bidi when available.
"""
import os
import sys
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as pdf_canvas

# ── Arabic text support ───────────────────────────────────────────────────────

_FONT_REGISTERED = False
_MAIN_FONT = 'Helvetica'
_BOLD_FONT = 'Helvetica-Bold'

_ARABIC_FONT_CANDIDATES = []
if sys.platform == 'win32':
    _ARABIC_FONT_CANDIDATES += [
        r'C:\Windows\Fonts\arial.ttf',
        r'C:\Windows\Fonts\tahoma.ttf',
        r'C:\Windows\Fonts\trebuc.ttf',
    ]
_ARABIC_FONT_CANDIDATES += [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSans.ttf',
    '/usr/share/fonts/truetype/msttcorefonts/arial.ttf',
]


def _ensure_font():
    global _FONT_REGISTERED, _MAIN_FONT, _BOLD_FONT
    if _FONT_REGISTERED:
        return
    _FONT_REGISTERED = True
    for path in _ARABIC_FONT_CANDIDATES:
        if os.path.exists(path):
            try:
                pdfmetrics.registerFont(TTFont('SchoolFont', path))
                _MAIN_FONT = 'SchoolFont'
                _BOLD_FONT = 'SchoolFont'  # TTF doesn't split bold easily; use same
                return
            except Exception:
                pass


def _ar(text: str) -> str:
    """Reshape + bidi Arabic text so reportlab renders it correctly."""
    try:
        import arabic_reshaper
        from bidi.algorithm import get_display
        return get_display(arabic_reshaper.reshape(str(text)))
    except ImportError:
        return str(text)


# ── Colour palette ────────────────────────────────────────────────────────────

C_HEADER_BG  = colors.HexColor('#1a1a2e')
C_HEADER_SUB = colors.HexColor('#a5b4fc')
C_ACCENT     = colors.HexColor('#6366f1')
C_DARK       = colors.HexColor('#1e293b')
C_MID        = colors.HexColor('#4a5568')
C_LIGHT_BG   = colors.HexColor('#f8fafc')
C_BORDER     = colors.HexColor('#e2e8f0')
C_ROW_ALT    = colors.HexColor('#f1f5f9')
C_GREEN      = colors.HexColor('#10b981')
C_AMBER      = colors.HexColor('#d97706')
C_SLATE      = colors.HexColor('#94a3b8')
C_INDIGO_BG  = colors.HexColor('#eef2ff')


# ── Main generator ────────────────────────────────────────────────────────────

def generate_invoice_pdf(invoice_id: int) -> bytes:
    from .models import Invoice

    _ensure_font()
    f  = _MAIN_FONT
    fb = _BOLD_FONT

    invoice = (
        Invoice.objects
        .select_related('student__user', 'created_by')
        .prefetch_related('lines__class_ref', 'lines__plan')
        .get(pk=invoice_id)
    )

    buf = BytesIO()
    W, H = A4  # 595.27 × 841.89 pt
    c = pdf_canvas.Canvas(buf, pagesize=A4)

    mg    = 18 * mm   # side margin
    cw    = W - 2 * mg  # content width

    # ── HEADER BAND ───────────────────────────────────────────────────────────
    hh = 52 * mm
    c.setFillColor(C_HEADER_BG)
    c.rect(0, H - hh, W, hh, fill=1, stroke=0)

    # School name — centred
    c.setFillColor(colors.white)
    c.setFont(fb, 20)
    c.drawCentredString(W / 2, H - 17 * mm, 'Excellence School')

    c.setFont(f, 12)
    c.drawCentredString(W / 2, H - 27 * mm, _ar('نظام التميز للتعليم الخاص'))

    c.setFont(f, 9)
    c.setFillColor(C_HEADER_SUB)
    c.drawCentredString(W / 2, H - 36 * mm, 'Oran, Algérie  |  Tél : +213 XX XX XX XX')

    inv_type_label = ('FACTURE DE RENOUVELLEMENT' if invoice.invoice_type == 'RENEWAL'
                      else "FACTURE D'ABONNEMENT")
    c.setFont(f, 8)
    c.setFillColor(C_HEADER_SUB)
    c.drawCentredString(W / 2, H - 44 * mm, inv_type_label)

    # Invoice number — top right
    c.setFillColor(colors.white)
    c.setFont(fb, 11)
    c.drawRightString(W - mg, H - 16 * mm, f'N° {invoice.invoice_number}')
    c.setFont(f, 9)
    c.drawRightString(W - mg, H - 25 * mm, f'Date : {invoice.created_at.strftime("%d/%m/%Y")}')
    c.drawRightString(W - mg, H - 33 * mm, f'Heure : {invoice.created_at.strftime("%H:%M")}')

    y = H - hh - 5 * mm

    # ── INFO BOXES ────────────────────────────────────────────────────────────
    box_h = 30 * mm
    half  = cw / 2 - 3 * mm

    # Left — student
    _rounded_box(c, mg, y - box_h, half, box_h)
    c.setFont(f, 7)
    c.setFillColor(C_ACCENT)
    c.drawString(mg + 4 * mm, y - 6 * mm, 'ÉLÈVE / ' + _ar('التلميذ'))

    c.setFont(fb, 11)
    c.setFillColor(C_DARK)
    c.drawString(mg + 4 * mm, y - 14 * mm, invoice.student.full_name)

    c.setFont(f, 8)
    c.setFillColor(C_MID)
    level = invoice.student.level or '—'
    c.drawString(mg + 4 * mm, y - 21 * mm, f'Niveau : {level}')
    c.drawString(mg + 4 * mm, y - 27 * mm, f'Tél parent : {invoice.student.parent_phone or "—"}')

    # Right — admin
    rx = mg + half + 6 * mm
    _rounded_box(c, rx, y - box_h, half, box_h)
    c.setFont(f, 7)
    c.setFillColor(C_ACCENT)
    c.drawString(rx + 4 * mm, y - 6 * mm, 'ÉTABLI PAR / ' + _ar('أنشأها'))

    c.setFont(fb, 11)
    c.setFillColor(C_DARK)
    created_name = (
        (getattr(invoice.created_by, 'full_name', None) or invoice.created_by.email)
        if invoice.created_by else 'Administration'
    )
    c.drawString(rx + 4 * mm, y - 14 * mm, created_name)

    c.setFont(f, 8)
    c.setFillColor(C_MID)
    c.drawString(rx + 4 * mm, y - 21 * mm, 'Excellence School')
    c.drawString(rx + 4 * mm, y - 27 * mm,
                 f'{invoice.created_at.strftime("%d/%m/%Y")} à {invoice.created_at.strftime("%H:%M")}')

    y -= box_h + 6 * mm

    # ── TABLE HEADER ─────────────────────────────────────────────────────────
    # Section label
    c.setFont(fb, 8)
    c.setFillColor(C_ACCENT)
    c.drawString(mg, y, 'DÉTAIL DES ABONNEMENTS / ' + _ar('تفاصيل الاشتراكات'))
    y -= 4 * mm

    th = 8 * mm  # table header height
    c.setFillColor(C_DARK)
    c.rect(mg, y - th, cw, th, fill=1, stroke=0)

    # Column x positions and widths
    col_w = [cw * 0.30, cw * 0.27, cw * 0.11, cw * 0.12, cw * 0.20]
    col_x = [mg + sum(col_w[:i]) for i in range(5)]

    c.setFillColor(colors.white)
    c.setFont(f, 8)
    headers = [
        'Matière / ' + _ar('المادة'),
        'Forfait / ' + _ar('الاشتراك'),
        'Séances',
        'Déduction',
        'Prix / ' + _ar('الثمن'),
    ]
    for i, hdr in enumerate(headers):
        if i == 4:
            c.drawRightString(col_x[i] + col_w[i] - 2 * mm, y - 5.3 * mm, hdr)
        else:
            c.drawString(col_x[i] + 2 * mm, y - 5.3 * mm, hdr)

    y -= th

    # ── TABLE ROWS ────────────────────────────────────────────────────────────
    lines = list(invoice.lines.select_related('class_ref', 'plan').all())
    row_h = 9 * mm
    table_top = y

    for idx, line in enumerate(lines):
        bg = C_ROW_ALT if idx % 2 == 0 else colors.white
        c.setFillColor(bg)
        c.rect(mg, y - row_h, cw, row_h, fill=1, stroke=0)

        # Separator
        c.setStrokeColor(C_BORDER)
        c.setLineWidth(0.4)
        c.line(mg, y - row_h, mg + cw, y - row_h)

        c.setFillColor(C_DARK)
        c.setFont(f, 8.5)
        # Class name (truncate to fit)
        class_name = line.class_ref.name
        if len(class_name) > 30:
            class_name = class_name[:28] + '…'
        c.drawString(col_x[0] + 2 * mm, y - 5.8 * mm, class_name)

        plan_name = line.plan.name
        if len(plan_name) > 25:
            plan_name = plan_name[:23] + '…'
        c.drawString(col_x[1] + 2 * mm, y - 5.8 * mm, plan_name)

        c.drawCentredString(col_x[2] + col_w[2] / 2, y - 5.8 * mm, str(line.sessions))

        if line.debt_deducted > 0:
            c.setFillColor(C_AMBER)
            c.drawCentredString(col_x[3] + col_w[3] / 2, y - 5.8 * mm, f'-{line.debt_deducted}')
        else:
            c.setFillColor(C_SLATE)
            c.drawCentredString(col_x[3] + col_w[3] / 2, y - 5.8 * mm, '—')

        c.setFillColor(C_DARK)
        c.setFont(fb, 8.5)
        c.drawRightString(col_x[4] + col_w[4] - 2 * mm, y - 5.8 * mm,
                          f'{int(line.unit_price):,} DA')

        y -= row_h

    # Table outer border
    c.setStrokeColor(C_BORDER)
    c.setLineWidth(0.8)
    c.rect(mg, y, cw, table_top - y, fill=0, stroke=1)

    y -= 5 * mm

    # ── TOTALS ────────────────────────────────────────────────────────────────
    tot_x = mg + cw * 0.53
    tot_w = cw * 0.47

    def _tot_row(label, value, bold=False, highlight=False):
        nonlocal y
        row_bg_h = 7 * mm
        if highlight:
            c.setFillColor(C_INDIGO_BG)
            c.roundRect(tot_x, y - row_bg_h, tot_w, row_bg_h, 3, fill=1, stroke=0)
        fnt = fb if bold else f
        sz  = 11 if bold else 9
        c.setFont(fnt, sz)
        c.setFillColor(C_DARK if bold else C_MID)
        c.drawString(tot_x + 3 * mm, y - 5 * mm, label)
        c.drawRightString(tot_x + tot_w - 3 * mm, y - 5 * mm, value)
        y -= row_bg_h

    _tot_row('Sous-total :', f'{int(invoice.subtotal):,} DA')
    if invoice.debt_deducted_total > 0:
        _tot_row('Dette déduite :', f'-{int(invoice.debt_deducted_total):,} DA')

    # Divider above total
    c.setStrokeColor(C_ACCENT)
    c.setLineWidth(1.5)
    c.line(tot_x, y, tot_x + tot_w, y)
    c.setLineWidth(1)

    _tot_row('TOTAL :', f'{int(invoice.total_amount):,} DA', bold=True, highlight=True)

    # Arabic total label under TOTAL row
    c.setFont(f, 8)
    c.setFillColor(C_SLATE)
    c.drawRightString(tot_x + tot_w - 3 * mm, y + 1 * mm, _ar('المبلغ الإجمالي'))

    y -= 8 * mm

    # ── STATUS BADGE ─────────────────────────────────────────────────────────
    if invoice.status == 'PAID':
        badge_col = C_GREEN
        badge_bg  = colors.HexColor('#ecfdf5')
        badge_txt = '✓  PAYÉ / ' + _ar('مدفوع')
    else:
        badge_col = C_AMBER
        badge_bg  = colors.HexColor('#fffbeb')
        badge_txt = '⏳  EN ATTENTE / ' + _ar('في انتظار الدفع')

    badge_w = cw * 0.50
    badge_h = 10 * mm
    c.setFillColor(badge_bg)
    c.roundRect(mg, y - badge_h, badge_w, badge_h, 5, fill=1, stroke=0)
    c.setStrokeColor(badge_col)
    c.setLineWidth(0.8)
    c.roundRect(mg, y - badge_h, badge_w, badge_h, 5, fill=0, stroke=1)
    c.setFont(fb, 10)
    c.setFillColor(badge_col)
    c.drawString(mg + 5 * mm, y - 6.5 * mm, badge_txt)

    y -= badge_h + 6 * mm

    # ── NOTES ─────────────────────────────────────────────────────────────────
    if invoice.notes:
        c.setFont(f, 8)
        c.setFillColor(C_MID)
        c.drawString(mg, y, f'Note : {invoice.notes}')
        y -= 5 * mm

    c.setFont(f, 8)
    c.setFillColor(C_MID)
    c.drawString(mg, y, 'Les séances sont valables jusqu\'à épuisement du forfait.')
    y -= 4 * mm
    c.setFont(f, 8)
    c.setFillColor(C_SLATE)
    c.drawRightString(mg + cw, y, _ar('ملاحظة: الحصص صالحة إلى غاية انتهاء الاشتراك'))

    # ── FOOTER ────────────────────────────────────────────────────────────────
    fy = 14 * mm
    c.setStrokeColor(C_BORDER)
    c.setLineWidth(0.6)
    c.line(mg, fy + 9 * mm, mg + cw, fy + 9 * mm)

    c.setFont(f, 9)
    c.setFillColor(C_MID)
    c.drawCentredString(W / 2, fy + 4.5 * mm, 'Merci de votre confiance — ' + _ar('شكراً لثقتكم'))
    c.setFont(f, 7.5)
    c.setFillColor(C_SLATE)
    c.drawCentredString(W / 2, fy, 'Excellence School © 2026')

    c.save()
    return buf.getvalue()


# ── Helpers ───────────────────────────────────────────────────────────────────

def _rounded_box(c, x, y, w, h, radius=4):
    c.setFillColor(C_LIGHT_BG)
    c.setStrokeColor(C_BORDER)
    c.setLineWidth(0.6)
    c.roundRect(x, y, w, h, radius, fill=1, stroke=1)
