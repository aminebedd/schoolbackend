from decimal import Decimal
from datetime import datetime as _dt

from django.db import models
from django.db.models import Sum
from django.utils import timezone
from accounts.models import User


class SchoolLevel(models.TextChoices):
    PRIMARY_1 = '1AP', '1ère Année Primaire'
    PRIMARY_2 = '2AP', '2ème Année Primaire'
    PRIMARY_3 = '3AP', '3ème Année Primaire'
    PRIMARY_4 = '4AP', '4ème Année Primaire'
    PRIMARY_5 = '5AP', '5ème Année Primaire'
    MIDDLE_1  = '1AM', '1ère Année Moyenne'
    MIDDLE_2  = '2AM', '2ème Année Moyenne'
    MIDDLE_3  = '3AM', '3ème Année Moyenne'
    MIDDLE_4  = '4AM', '4ème Année Moyenne'
    HIGH_1    = '1AS', '1ère Année Secondaire'
    HIGH_2    = '2AS', '2ème Année Secondaire'
    HIGH_3    = '3AS', '3ème Année Secondaire (Terminale)'


class StudentPlanStatus(models.TextChoices):
    ACTIVE    = 'ACTIVE',    'Active'
    COMPLETED = 'COMPLETED', 'Completed'
    EXPIRED   = 'EXPIRED',   'Expired'


class Teacher(models.Model):
    user        = models.OneToOneField(User, on_delete=models.CASCADE, related_name='teacher_profile')
    first_name  = models.CharField(max_length=100)
    last_name   = models.CharField(max_length=100)
    phone       = models.CharField(max_length=20)
    speciality  = models.CharField(max_length=150)
    created_at  = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['last_name', 'first_name']

    def __str__(self):
        return f'{self.first_name} {self.last_name}'

    @property
    def full_name(self):
        return f'{self.first_name} {self.last_name}'


class Student(models.Model):
    user           = models.OneToOneField(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='student_profile')
    first_name     = models.CharField(max_length=100)
    last_name      = models.CharField(max_length=100)
    student_phone  = models.CharField(max_length=20, blank=True)
    parent_phone   = models.CharField(max_length=20)
    optional_phone = models.CharField(max_length=20, blank=True)
    level          = models.CharField(max_length=200, blank=True)
    is_active      = models.BooleanField(default=True)
    created_at     = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['last_name', 'first_name']

    def __str__(self):
        return f'{self.first_name} {self.last_name}'

    @property
    def full_name(self):
        return f'{self.first_name} {self.last_name}'

    @property
    def active_plan(self):
        return self.plans.filter(status=StudentPlanStatus.ACTIVE).first()

    # ── Money ────────────────────────────────────────────────────────────────
    # Decimal throughout: binary floats lose cents and the totals stop matching.
    # The remaining balance is always derived, never stored.

    @property
    def total_owed(self):
        """Sum of the price of every subscription this student has taken."""
        total = self.plans.aggregate(t=Sum('plan__price'))['t']
        return total if total is not None else Decimal('0.00')

    @property
    def total_paid(self):
        """Sum of every payment actually recorded for this student."""
        total = self.payments.aggregate(t=Sum('amount'))['t']
        return total if total is not None else Decimal('0.00')

    @property
    def remaining_balance(self):
        """Owed minus paid. Negative means the student paid in advance."""
        return self.total_owed - self.total_paid


class Plan(models.Model):
    """A plan template — session-based only (no duration/monthly concept)."""
    name       = models.CharField(max_length=150)
    sessions   = models.IntegerField(help_text='Number of sessions in this plan')
    price      = models.DecimalField(max_digits=10, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return f'{self.name} ({self.sessions} séances)'


class StudentPlan(models.Model):
    """Tracks a student's plan for a specific class.

    Multiple records per (student, class_ref) are allowed — each renewal creates
    a new record. The active one has status=ACTIVE; old ones have COMPLETED or EXPIRED.

    remaining_sessions can go negative (debt). debt_deducted records sessions
    deducted at the start of this plan due to the previous plan's debt.
    """
    student            = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='plans')
    class_ref          = models.ForeignKey(
        'classes.Class', on_delete=models.CASCADE, related_name='student_plans'
    )
    plan               = models.ForeignKey(
        Plan, on_delete=models.PROTECT, related_name='student_plans'
    )
    remaining_sessions = models.IntegerField()
    total_sessions     = models.PositiveIntegerField()
    status             = models.CharField(max_length=10, choices=StudentPlanStatus.choices, default=StudentPlanStatus.ACTIVE)
    start_date         = models.DateField()
    completed_at       = models.DateTimeField(null=True, blank=True)
    debt_deducted      = models.IntegerField(default=0)
    created_at         = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.student} — {self.class_ref} — {self.plan} ({self.status})'

    def save(self, *args, **kwargs):
        # Auto-populate session counts only when not explicitly provided.
        if self.pk is None and self.remaining_sessions is None:
            self.remaining_sessions = self.plan.sessions
            self.total_sessions = self.plan.sessions
        super().save(*args, **kwargs)
        self._sync_student_status()

    def _sync_student_status(self):
        student = self.student
        has_active = student.plans.filter(status=StudentPlanStatus.ACTIVE).exists()
        Student.objects.filter(pk=student.pk).update(is_active=has_active)

    def check_expiry(self):
        if self.status == StudentPlanStatus.ACTIVE and self.remaining_sessions <= 0:
            self.status = StudentPlanStatus.EXPIRED
            self.save(update_fields=['status'])
            return True
        return False


# ── Invoice ──────────────────────────────────────────────────────────────────

class InvoiceType(models.TextChoices):
    NEW     = 'NEW',     'Nouveau'
    RENEWAL = 'RENEWAL', 'Renouvellement'


class InvoiceStatus(models.TextChoices):
    PAID    = 'PAID',    'Payée'
    PENDING = 'PENDING', 'En attente'


class Invoice(models.Model):
    invoice_number      = models.CharField(max_length=20, unique=True)
    student             = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='invoices')
    invoice_type        = models.CharField(max_length=10, choices=InvoiceType.choices)
    status              = models.CharField(max_length=10, choices=InvoiceStatus.choices, default=InvoiceStatus.PAID)
    subtotal            = models.DecimalField(max_digits=10, decimal_places=2)
    debt_deducted_total = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    total_amount        = models.DecimalField(max_digits=10, decimal_places=2)
    created_by          = models.ForeignKey(User, on_delete=models.PROTECT, related_name='created_invoices')
    created_at          = models.DateTimeField(auto_now_add=True)
    notes               = models.TextField(blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.invoice_number} — {self.student}'

    @classmethod
    def next_invoice_number(cls):
        year = _dt.now().year
        prefix = f'EXC-{year}-'
        last = (
            cls.objects
            .filter(invoice_number__startswith=prefix)
            .order_by('-invoice_number')
            .values_list('invoice_number', flat=True)
            .first()
        )
        seq = int(last.rsplit('-', 1)[-1]) + 1 if last else 1
        return f'{prefix}{seq:04d}'


class InvoiceLine(models.Model):
    invoice       = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name='lines')
    class_ref     = models.ForeignKey('classes.Class', on_delete=models.CASCADE, related_name='+')
    plan          = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name='+')
    sessions      = models.IntegerField()
    debt_deducted = models.IntegerField(default=0)
    net_sessions  = models.IntegerField()
    unit_price    = models.DecimalField(max_digits=10, decimal_places=2)
    total_price   = models.DecimalField(max_digits=10, decimal_places=2)

    def __str__(self):
        return f'{self.invoice.invoice_number} — {self.class_ref.name}'


# ── Payment ──────────────────────────────────────────────────────────────────

class PaymentMethod(models.TextChoices):
    CASH     = 'CASH',     'Espèces'
    TRANSFER = 'TRANSFER', 'Virement'
    CHEQUE   = 'CHEQUE',   'Chèque'


class Payment(models.Model):
    """A single amount actually handed over by a student.

    The remaining balance is never stored here — it is derived from
    Student.total_owed minus the sum of these rows, so it cannot drift.
    """
    receipt_number = models.CharField(max_length=20, unique=True)
    student        = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='payments')
    amount         = models.DecimalField(max_digits=10, decimal_places=2)
    paid_at        = models.DateTimeField(default=timezone.now)
    method         = models.CharField(max_length=10, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    note           = models.TextField(blank=True)
    created_by     = models.ForeignKey(User, on_delete=models.PROTECT, related_name='created_payments')
    created_at     = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-paid_at', '-id']

    def __str__(self):
        return f'{self.receipt_number} — {self.student} — {self.amount}'

    @classmethod
    def next_receipt_number(cls):
        """Allocate the next EXC-<year>-NNNN number.

        Must be called inside transaction.atomic(). select_for_update() locks the
        current highest row so a concurrent transaction blocks instead of reading
        the same sequence value; the unique constraint on receipt_number is the
        backstop for the very first number of a year, when there is no row to lock.
        """
        year = timezone.localdate().year
        prefix = f'EXC-{year}-'
        last = (
            cls.objects
            .select_for_update()
            .filter(receipt_number__startswith=prefix)
            .order_by('-receipt_number')
            .values_list('receipt_number', flat=True)
            .first()
        )
        seq = int(last.rsplit('-', 1)[-1]) + 1 if last else 1
        return f'{prefix}{seq:04d}'
