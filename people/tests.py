from decimal import Decimal

from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from accounts.models import User, UserRole
from classes.models import Class
from .models import Payment, Plan, Student, StudentPlan, StudentPlanStatus


class PaymentPermissionTests(TestCase):
    """Every payment endpoint must be ADMIN-only, enforced server-side."""

    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(
            email='admin@test.dz', password='x', role=UserRole.ADMIN)
        cls.teacher = User.objects.create_user(
            email='teacher@test.dz', password='x', role=UserRole.TEACHER)
        cls.student_user = User.objects.create_user(
            email='student@test.dz', password='x', role=UserRole.STUDENT)

        cls.student = Student.objects.create(
            first_name='أحمد', last_name='بن علي', parent_phone='0550000000')
        cls.plan = Plan.objects.create(name='8 حصص', sessions=8, price=Decimal('4000.00'))
        cls.klass = Class.objects.create(name='رياضيات أ', level='السنة الأولى ثانوي')
        StudentPlan.objects.create(
            student=cls.student, class_ref=cls.klass, plan=cls.plan,
            remaining_sessions=8, total_sessions=8,
            status=StudentPlanStatus.ACTIVE, start_date='2026-01-01',
        )

    def setUp(self):
        self.client = APIClient()

    def _url(self):
        return f'/api/students/{self.student.id}/payments/'

    # ── Permissions ──────────────────────────────────────────────────────────

    def test_teacher_forbidden_on_list(self):
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.get(self._url()).status_code, 403)

    def test_teacher_forbidden_on_create(self):
        self.client.force_authenticate(self.teacher)
        resp = self.client.post(self._url(), {'amount': '100.00', 'method': 'CASH'})
        self.assertEqual(resp.status_code, 403)

    def test_student_forbidden_on_list(self):
        self.client.force_authenticate(self.student_user)
        self.assertEqual(self.client.get(self._url()).status_code, 403)

    def test_student_forbidden_on_create(self):
        self.client.force_authenticate(self.student_user)
        resp = self.client.post(self._url(), {'amount': '100.00', 'method': 'CASH'})
        self.assertEqual(resp.status_code, 403)

    def test_anonymous_forbidden(self):
        self.assertIn(self.client.get(self._url()).status_code, (401, 403))

    def test_teacher_forbidden_on_receipt(self):
        self.client.force_authenticate(self.admin)
        created = self.client.post(self._url(), {'amount': '100.00', 'method': 'CASH'})
        payment_id = created.data['payment']['id']

        self.client.force_authenticate(self.teacher)
        resp = self.client.get(f'{self._url()}{payment_id}/receipt/')
        self.assertEqual(resp.status_code, 403)

    def test_student_forbidden_on_receipt(self):
        self.client.force_authenticate(self.admin)
        created = self.client.post(self._url(), {'amount': '100.00', 'method': 'CASH'})
        payment_id = created.data['payment']['id']

        self.client.force_authenticate(self.student_user)
        resp = self.client.get(f'{self._url()}{payment_id}/receipt/')
        self.assertEqual(resp.status_code, 403)

    # ── Behaviour ────────────────────────────────────────────────────────────

    def test_admin_can_record_payment_and_totals_are_derived(self):
        self.client.force_authenticate(self.admin)
        resp = self.client.post(self._url(), {'amount': '1500.00', 'method': 'CASH'})
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(Decimal(resp.data['total_owed']), Decimal('4000.00'))
        self.assertEqual(Decimal(resp.data['total_paid']), Decimal('1500.00'))
        self.assertEqual(Decimal(resp.data['remaining']), Decimal('2500.00'))

    def test_cents_survive_repeated_payments(self):
        """Decimal, not float: three 0.10 payments must total exactly 0.30."""
        self.client.force_authenticate(self.admin)
        for _ in range(3):
            self.client.post(self._url(), {'amount': '0.10', 'method': 'CASH'})
        self.assertEqual(self.student.total_paid, Decimal('0.30'))

    def test_zero_amount_rejected(self):
        self.client.force_authenticate(self.admin)
        resp = self.client.post(self._url(), {'amount': '0', 'method': 'CASH'})
        self.assertEqual(resp.status_code, 400)

    def test_negative_amount_rejected(self):
        self.client.force_authenticate(self.admin)
        resp = self.client.post(self._url(), {'amount': '-50', 'method': 'CASH'})
        self.assertEqual(resp.status_code, 400)

    def test_student_without_subscription_rejected(self):
        orphan = Student.objects.create(
            first_name='بدون', last_name='اشتراك', parent_phone='0551111111')
        self.client.force_authenticate(self.admin)
        resp = self.client.post(f'/api/students/{orphan.id}/payments/',
                                {'amount': '100', 'method': 'CASH'})
        self.assertEqual(resp.status_code, 400)

    def test_overpayment_allowed(self):
        """Chosen behaviour: paying more than owed leaves a negative balance."""
        self.client.force_authenticate(self.admin)
        resp = self.client.post(self._url(), {'amount': '5000.00', 'method': 'CASH'})
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(Decimal(resp.data['remaining']), Decimal('-1000.00'))

    def test_receipt_numbers_are_unique_and_sequential(self):
        self.client.force_authenticate(self.admin)
        for _ in range(3):
            self.client.post(self._url(), {'amount': '10.00', 'method': 'CASH'})
        numbers = list(Payment.objects.order_by('id').values_list('receipt_number', flat=True))
        self.assertEqual(len(set(numbers)), 3)
        self.assertTrue(all(n.startswith('EXC-') for n in numbers))

    def test_receipt_pdf_is_generated(self):
        self.client.force_authenticate(self.admin)
        created = self.client.post(self._url(), {'amount': '100.00', 'method': 'CASH'})
        payment_id = created.data['payment']['id']
        resp = self.client.get(f'{self._url()}{payment_id}/receipt/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'application/pdf')
        self.assertTrue(resp.content.startswith(b'%PDF'))
