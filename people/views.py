import logging
from datetime import date as date_module
from decimal import Decimal
from dateutil.relativedelta import relativedelta
from django.core.cache import cache
from django.db import transaction
from django.db.models import Q, Sum, Count, Avg
from django.db.models.deletion import ProtectedError
from django.db.models.functions import ExtractYear, ExtractMonth
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import ViewSet

from accounts.models import User
from accounts.permissions import IsAdmin, IsStudent, IsSuperAdmin
from notifications.models import Notification
from .models import (
    Teacher, Student, Plan, StudentPlan, StudentPlanStatus, SchoolLevel,
    Invoice, InvoiceLine, InvoiceType, InvoiceStatus,
    Payment,
)
from .serializers import (
    TeacherReadSerializer, TeacherCreateSerializer, TeacherUpdateSerializer,
    StudentReadSerializer, StudentCreateSerializer, StudentUpdateSerializer,
    StudentCreateAccountSerializer,
    PlanSerializer, StudentPlanSerializer, StudentPlanWriteSerializer,
    BatchPlanItemSerializer, InvoiceSerializer,
    PaymentSerializer, PaymentCreateSerializer,
)

logger = logging.getLogger(__name__)


class DashboardStatsView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        cached = cache.get('dashboard_stats')
        if cached:
            return Response(cached)
        data = {
            'total_teachers': Teacher.objects.count(),
            'total_active_students': Student.objects.filter(is_active=True).count(),
            'total_expired_students': Student.objects.filter(is_active=False).count(),
            'total_plans': Plan.objects.count(),
        }
        cache.set('dashboard_stats', data, 60)
        return Response(data)


class MyStudentProfileView(APIView):
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request):
        student = getattr(request.user, 'student_profile', None)
        if not student:
            return Response({'detail': 'لم يتم العثور على ملف التلميذ.'}, status=404)
        qs = Student.objects.select_related('user').prefetch_related('plans__plan').filter(pk=student.pk)
        return Response(StudentReadSerializer(qs.first()).data)


class TeacherViewSet(ViewSet):
    permission_classes = [IsAdmin]

    def list(self, request):
        qs = Teacher.objects.select_related('user').all()
        q = request.query_params.get('q', '').strip()
        if q:
            qs = qs.filter(
                Q(first_name__icontains=q) | Q(last_name__icontains=q) |
                Q(speciality__icontains=q) | Q(user__email__icontains=q)
            )
        return Response(TeacherReadSerializer(qs, many=True).data)

    def create(self, request):
        ser = TeacherCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        teacher = ser.save()
        data = TeacherReadSerializer(teacher).data
        data['_password'] = getattr(teacher, '_plain_password', None)
        return Response(data, status=status.HTTP_201_CREATED)

    def retrieve(self, request, pk=None):
        teacher = get_object_or_404(Teacher.objects.select_related('user'), pk=pk)
        return Response(TeacherReadSerializer(teacher).data)

    def partial_update(self, request, pk=None):
        teacher = get_object_or_404(Teacher.objects.select_related('user'), pk=pk)
        ser = TeacherUpdateSerializer(teacher, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(TeacherReadSerializer(teacher).data)

    def destroy(self, request, pk=None):
        teacher = get_object_or_404(Teacher.objects.select_related('user'), pk=pk)
        user = teacher.user
        teacher.delete()
        try:
            user.delete()
        except ProtectedError:
            return Response(
                {'detail': 'لا يمكن حذف حساب المستخدم لأنه مرتبط بسجلات أخرى.'},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class StudentViewSet(ViewSet):
    permission_classes = [IsAdmin]

    def _qs(self):
        return Student.objects.select_related('user').prefetch_related(
            'plans__plan', 'plans__class_ref__teacher', 'enrolled_classes',
        )

    def list(self, request):
        qs = self._qs().filter(is_active=True)
        q = request.query_params.get('q', '').strip()
        if q:
            qs = qs.filter(
                Q(first_name__icontains=q) | Q(last_name__icontains=q) |
                Q(user__email__icontains=q) | Q(parent_phone__icontains=q)
            )
        return Response(StudentReadSerializer(qs, many=True).data)

    @action(detail=False, methods=['get'], url_path='expired')
    def expired(self, request):
        qs = self._qs().filter(is_active=False)
        return Response(StudentReadSerializer(qs, many=True).data)

    def create(self, request):
        ser = StudentCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        invoice_data = None
        with transaction.atomic():
            student = ser.save()
            created_sps = getattr(student, '_created_sps', [])
            if created_sps:
                line_data = [
                    {
                        'class_ref': sp.class_ref,
                        'plan': sp.plan,
                        'sessions': sp.plan.sessions,
                        'debt_deducted': 0,
                        'net_sessions': sp.plan.sessions,
                        'unit_price': sp.plan.price,
                        'total_price': sp.plan.price,
                    }
                    for sp in created_sps
                ]
                subtotal = sum(ld['unit_price'] for ld in line_data)
                invoice = Invoice.objects.create(
                    invoice_number=Invoice.next_invoice_number(),
                    student=student,
                    invoice_type=InvoiceType.NEW,
                    status=InvoiceStatus.PAID,
                    subtotal=subtotal,
                    debt_deducted_total=Decimal('0'),
                    total_amount=subtotal,
                    created_by=request.user,
                )
                for ld in line_data:
                    InvoiceLine.objects.create(invoice=invoice, **ld)
                invoice_data = InvoiceSerializer(invoice).data
        data = StudentReadSerializer(student).data
        data['_password'] = getattr(student, '_plain_password', None)
        data['invoice'] = invoice_data
        return Response(data, status=status.HTTP_201_CREATED)

    def retrieve(self, request, pk=None):
        student = get_object_or_404(self._qs(), pk=pk)
        return Response(StudentReadSerializer(student).data)

    def partial_update(self, request, pk=None):
        student = get_object_or_404(self._qs(), pk=pk)
        ser = StudentUpdateSerializer(student, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(StudentReadSerializer(student).data)

    def destroy(self, request, pk=None):
        student = get_object_or_404(self._qs(), pk=pk)
        user = student.user
        student.delete()
        if user:
            try:
                user.delete()
            except ProtectedError:
                return Response(
                    {'detail': 'لا يمكن حذف حساب المستخدم لأنه مرتبط بسجلات أخرى.'},
                    status=status.HTTP_409_CONFLICT,
                )
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['get'], url_path='plans')
    def plans(self, request, pk=None):
        student = get_object_or_404(Student, pk=pk)
        qs = (
            StudentPlan.objects
            .filter(student=student)
            .select_related('plan', 'class_ref__teacher')
            .order_by('-created_at')
        )
        return Response(StudentPlanSerializer(qs, many=True).data)

    @action(detail=True, methods=['get'], url_path='subscription-history')
    def subscription_history(self, request, pk=None):
        """Return all StudentPlan records for this student with a summary row."""
        student = get_object_or_404(Student, pk=pk)
        qs = (
            StudentPlan.objects
            .filter(student=student)
            .select_related('plan', 'class_ref__speciality')
            .order_by('-created_at')
        )
        history_data = StudentPlanSerializer(qs, many=True).data

        all_sps = list(qs)
        # Decimal, not float — cents must survive so this matches the payment totals.
        total_owed = student.total_owed
        total_purchased = sum(sp.total_sessions for sp in all_sps)
        total_used = sum(sp.total_sessions - sp.remaining_sessions for sp in all_sps)
        total_debt = sum(-sp.remaining_sessions for sp in all_sps if sp.remaining_sessions < 0)

        return Response({
            'history': history_data,
            'summary': {
                'total_paid': total_owed,
                'total_purchased': total_purchased,
                'total_used': total_used,
                'total_debt': total_debt,
            },
        })

    @action(detail=True, methods=['get', 'post'], url_path='payments')
    def payments(self, request, pk=None):
        """GET  → payments list + total_owed / total_paid / remaining.
        POST → record one payment and return it with the refreshed totals.
        """
        student = get_object_or_404(Student, pk=pk)

        if request.method == 'GET':
            return Response(self._payment_totals(student))

        serializer = PaymentCreateSerializer(data=request.data, context={'student': student})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        with transaction.atomic():
            payment = Payment.objects.create(
                receipt_number=Payment.next_receipt_number(),
                student=student,
                amount=data['amount'],
                method=data['method'],
                note=data.get('note', ''),
                created_by=request.user,
            )

        logger.info(
            'Payment recorded: receipt=%s amount=%s student_id=%s by_user_id=%s',
            payment.receipt_number, payment.amount, student.id, request.user.id,
        )

        body = self._payment_totals(student)
        body['payment'] = PaymentSerializer(payment).data
        return Response(body, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'], url_path=r'payments/(?P<payment_id>\d+)/receipt')
    def payment_receipt(self, request, pk=None, payment_id=None):
        """Thermal-roll receipt for one payment."""
        from .payment_receipt_pdf import generate_payment_receipt_pdf

        student = get_object_or_404(Student, pk=pk)
        payment = get_object_or_404(Payment, pk=payment_id, student=student)
        pdf = generate_payment_receipt_pdf(payment.id)
        response = HttpResponse(pdf, content_type='application/pdf')
        response['Content-Disposition'] = f'inline; filename="receipt-{payment.receipt_number}.pdf"'
        return response

    @staticmethod
    def _payment_totals(student):
        """Balance is always derived here, never read from a stored column."""
        payments = student.payments.select_related('created_by').all()
        return {
            'total_owed': student.total_owed,
            'total_paid': student.total_paid,
            'remaining': student.remaining_balance,
            'payments': PaymentSerializer(payments, many=True).data,
        }

    @action(detail=False, methods=['get'], url_path='expired-plans')
    def expired_plans(self, request):
        qs = (
            StudentPlan.objects
            .filter(status=StudentPlanStatus.EXPIRED)
            .select_related('student__user', 'plan', 'class_ref__teacher')
            .order_by('student__last_name', 'student__first_name', 'class_ref__name')
        )
        grouped = {}
        for sp in qs:
            student = sp.student
            entry = grouped.setdefault(student.id, {
                'student_id': student.id,
                'student_name': student.full_name,
                'student_email': student.user.email if student.user else '',
                'plans': [],
            })
            entry['plans'].append(StudentPlanSerializer(sp).data)
        return Response(list(grouped.values()))

    @action(detail=True, methods=['post'], url_path='assign-plan')
    def assign_plan(self, request, pk=None):
        student = get_object_or_404(Student.objects.select_related('user'), pk=pk)
        ser = StudentPlanWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        vd = ser.validated_data
        class_ref = vd['class_ref']

        if not class_ref.students.filter(pk=student.pk).exists():
            return Response(
                {'detail': 'هذا التلميذ غير مسجل في هذا القسم.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Block only if an ACTIVE plan already exists for this class
        if StudentPlan.objects.filter(
            student=student, class_ref=class_ref, status=StudentPlanStatus.ACTIVE
        ).exists():
            return Response(
                {'detail': 'يوجد اشتراك نشط بالفعل لهذا القسم. يرجى استخدام خيار التجديد.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        sp = StudentPlan.objects.create(
            student=student,
            class_ref=class_ref,
            plan=vd['plan'],
            start_date=date_module.today(),
        )
        return Response(StudentPlanSerializer(sp).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='renew-plan')
    def renew_plan(self, request, pk=None):
        student = get_object_or_404(Student.objects.select_related('user'), pk=pk)
        ser = StudentPlanWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        vd = ser.validated_data
        class_ref = vd['class_ref']
        new_plan  = vd['plan']

        with transaction.atomic():
            # Step 1: find and close the current ACTIVE plan
            old_sp = StudentPlan.objects.filter(
                student=student, class_ref=class_ref, status=StudentPlanStatus.ACTIVE
            ).first()
            debt = 0
            if old_sp:
                if old_sp.remaining_sessions < 0:
                    debt = abs(old_sp.remaining_sessions)
                old_sp.status = StudentPlanStatus.COMPLETED
                old_sp.completed_at = timezone.now()
                old_sp.save(update_fields=['status', 'completed_at'])

            # Step 2: create the new plan, deducting any prior debt
            new_remaining = new_plan.sessions - debt
            new_status = StudentPlanStatus.ACTIVE if new_remaining > 0 else StudentPlanStatus.EXPIRED

            new_sp = StudentPlan(
                student=student,
                class_ref=class_ref,
                plan=new_plan,
                start_date=date_module.today(),
                remaining_sessions=new_remaining,
                total_sessions=new_plan.sessions,
                debt_deducted=debt,
                status=new_status,
            )
            new_sp.save()

            # Step 3: notifications
            if debt > 0:
                if student.user:
                    Notification.objects.create(
                        recipient=student.user,
                        type=Notification.PLAN_RENEWED,
                        title='تم تجديد الاشتراك مع خصم الدين',
                        message=(
                            f'تم تجديد اشتراكك في مادة {class_ref.name}. '
                            f'تم خصم {debt} حصة من الدين. '
                            f'الحصص المتبقية: {new_remaining}/{new_plan.sessions}.'
                        ),
                    )
                # Notify admin users
                for admin_user in User.objects.filter(role='ADMIN'):
                    Notification.objects.create(
                        recipient=admin_user,
                        type=Notification.PLAN_RENEWED,
                        title='تجديد مع خصم دين',
                        message=(
                            f'تجديد اشتراك {student.full_name} — {class_ref.name}. '
                            f'الدين المخصوم: {debt} حصة. '
                            f'الرصيد: {new_remaining}/{new_plan.sessions}.'
                        ),
                    )
                # Additional alert if new plan is already exhausted
                if new_remaining <= 0 and student.user:
                    Notification.objects.create(
                        recipient=student.user,
                        type=Notification.PLAN_EXPIRED,
                        title='الاشتراك الجديد منتهٍ فور التجديد',
                        message=(
                            f'بعد خصم الدين ({debt} حصة)، رصيدك في مادة {class_ref.name}: '
                            f'{new_remaining} حصة. يرجى التواصل مع الإدارة.'
                        ),
                    )
            else:
                if student.user:
                    Notification.objects.create(
                        recipient=student.user,
                        type=Notification.PLAN_RENEWED,
                        title='تم تجديد الاشتراك',
                        message=f'تم تجديد اشتراكك في مادة {class_ref.name}. عدد الحصص: {new_plan.sessions}.',
                    )

        return Response(StudentPlanSerializer(new_sp).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='assign-plans')
    def assign_plans(self, request, pk=None):
        """Batch-assign plans for multiple classes and create ONE invoice."""
        student = get_object_or_404(Student.objects.select_related('user'), pk=pk)
        items = request.data
        if not isinstance(items, list) or not items:
            return Response({'detail': 'Expected a non-empty list.'}, status=status.HTTP_400_BAD_REQUEST)

        validated = []
        for item in items:
            ser = BatchPlanItemSerializer(data=item)
            ser.is_valid(raise_exception=True)
            validated.append(ser.validated_data)

        # Pre-validate before opening a transaction to avoid partial commits on validation error
        for vd in validated:
            if StudentPlan.objects.filter(
                student=student, class_ref=vd['class_ref'], status=StudentPlanStatus.ACTIVE
            ).exists():
                return Response(
                    {'detail': f'يوجد اشتراك نشط بالفعل للقسم {vd["class_ref"].name}.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        with transaction.atomic():
            created_sps = []
            line_data = []

            for vd in validated:
                class_ref = vd['class_ref']
                plan = vd['plan']

                if not class_ref.students.filter(pk=student.pk).exists():
                    class_ref.students.add(student)

                sp = StudentPlan.objects.create(
                    student=student, class_ref=class_ref, plan=plan,
                    start_date=date_module.today(),
                )
                created_sps.append(sp)
                line_data.append({
                    'class_ref': class_ref, 'plan': plan,
                    'sessions': plan.sessions, 'debt_deducted': 0,
                    'net_sessions': plan.sessions, 'unit_price': plan.price,
                    'total_price': plan.price,
                })

            subtotal = sum(d['unit_price'] for d in line_data)
            invoice = Invoice.objects.create(
                invoice_number=Invoice.next_invoice_number(),
                student=student,
                invoice_type=InvoiceType.NEW,
                status=InvoiceStatus.PAID,
                subtotal=subtotal,
                debt_deducted_total=Decimal('0'),
                total_amount=subtotal,
                created_by=request.user,
            )
            for ld in line_data:
                InvoiceLine.objects.create(invoice=invoice, **ld)

        return Response({
            'student_plans': StudentPlanSerializer(created_sps, many=True).data,
            'invoice': InvoiceSerializer(invoice).data,
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='renew-plans')
    def renew_plans(self, request, pk=None):
        """Batch-renew plans for multiple classes and create ONE invoice."""
        student = get_object_or_404(Student.objects.select_related('user'), pk=pk)
        items = request.data
        if not isinstance(items, list) or not items:
            return Response({'detail': 'Expected a non-empty list.'}, status=status.HTTP_400_BAD_REQUEST)

        validated = []
        for item in items:
            ser = BatchPlanItemSerializer(data=item)
            ser.is_valid(raise_exception=True)
            validated.append(ser.validated_data)

        with transaction.atomic():
            created_sps = []
            line_data = []
            total_debt_deducted = Decimal('0')

            for vd in validated:
                class_ref = vd['class_ref']
                new_plan = vd['plan']

                old_sp = StudentPlan.objects.filter(
                    student=student, class_ref=class_ref, status=StudentPlanStatus.ACTIVE
                ).first()
                debt = 0
                if old_sp:
                    if old_sp.remaining_sessions < 0:
                        debt = abs(old_sp.remaining_sessions)
                    old_sp.status = StudentPlanStatus.COMPLETED
                    old_sp.completed_at = timezone.now()
                    old_sp.save(update_fields=['status', 'completed_at'])

                new_remaining = new_plan.sessions - debt
                new_sp_status = StudentPlanStatus.ACTIVE if new_remaining > 0 else StudentPlanStatus.EXPIRED
                new_sp = StudentPlan(
                    student=student, class_ref=class_ref, plan=new_plan,
                    start_date=date_module.today(),
                    remaining_sessions=new_remaining, total_sessions=new_plan.sessions,
                    debt_deducted=debt, status=new_sp_status,
                )
                new_sp.save()
                created_sps.append(new_sp)
                total_debt_deducted += Decimal(str(debt))
                line_data.append({
                    'class_ref': class_ref, 'plan': new_plan,
                    'sessions': new_plan.sessions, 'debt_deducted': debt,
                    'net_sessions': new_plan.sessions - debt,
                    'unit_price': new_plan.price, 'total_price': new_plan.price,
                })

                # Notifications
                if student.user:
                    if debt > 0:
                        Notification.objects.create(
                            recipient=student.user, type=Notification.PLAN_RENEWED,
                            title='تم تجديد الاشتراك مع خصم الدين',
                            message=(
                                f'تم تجديد اشتراكك في مادة {class_ref.name}. '
                                f'تم خصم {debt} حصة من الدين. '
                                f'الحصص المتبقية: {new_remaining}/{new_plan.sessions}.'
                            ),
                        )
                    else:
                        Notification.objects.create(
                            recipient=student.user, type=Notification.PLAN_RENEWED,
                            title='تم تجديد الاشتراك',
                            message=f'تم تجديد اشتراكك في مادة {class_ref.name}. عدد الحصص: {new_plan.sessions}.',
                        )

            subtotal = sum(d['unit_price'] for d in line_data)
            invoice = Invoice.objects.create(
                invoice_number=Invoice.next_invoice_number(),
                student=student,
                invoice_type=InvoiceType.RENEWAL,
                status=InvoiceStatus.PAID,
                subtotal=subtotal,
                debt_deducted_total=total_debt_deducted,
                total_amount=subtotal,
                created_by=request.user,
            )
            for ld in line_data:
                InvoiceLine.objects.create(invoice=invoice, **ld)

        return Response({
            'student_plans': StudentPlanSerializer(created_sps, many=True).data,
            'invoice': InvoiceSerializer(invoice).data,
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'], url_path='invoices')
    def student_invoices(self, request, pk=None):
        """List all invoices for a specific student."""
        student = get_object_or_404(Student, pk=pk)
        qs = (
            Invoice.objects
            .filter(student=student)
            .prefetch_related('lines__class_ref', 'lines__plan')
            .select_related('created_by')
        )
        return Response(InvoiceSerializer(qs, many=True).data)

    @action(detail=True, methods=['post'], url_path='create-account')
    def create_account(self, request, pk=None):
        """Create a login account for a student who doesn't have one yet."""
        student = get_object_or_404(self._qs(), pk=pk)
        if student.user is not None:
            return Response(
                {'detail': 'هذا التلميذ لديه حساب بالفعل.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ser = StudentCreateAccountSerializer(data=request.data, context={'student': student})
        ser.is_valid(raise_exception=True)
        student = ser.save()
        data = StudentReadSerializer(student).data
        data['_password'] = getattr(student, '_plain_password', None)
        return Response(data, status=status.HTTP_201_CREATED)


class PlanViewSet(ViewSet):
    permission_classes = [IsAdmin]

    def list(self, request):
        return Response(PlanSerializer(Plan.objects.all(), many=True).data)

    def create(self, request):
        ser = PlanSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response(PlanSerializer(ser.save()).data, status=status.HTTP_201_CREATED)

    def retrieve(self, request, pk=None):
        plan = get_object_or_404(Plan, pk=pk)
        return Response(PlanSerializer(plan).data)

    def partial_update(self, request, pk=None):
        plan = get_object_or_404(Plan, pk=pk)
        ser = PlanSerializer(plan, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        return Response(PlanSerializer(ser.save()).data)

    def destroy(self, request, pk=None):
        plan = get_object_or_404(Plan, pk=pk)
        if plan.student_plans.exists():
            return Response(
                {'detail': 'لا يمكن حذف اشتراك مرتبط بتلاميذ.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        plan.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class InvoiceViewSet(ViewSet):
    permission_classes = [IsAdmin]

    def _qs(self):
        return (
            Invoice.objects
            .select_related('student__user', 'created_by')
            .prefetch_related('lines__class_ref', 'lines__plan')
        )

    def list(self, request):
        qs = self._qs()
        q = request.query_params.get('q', '').strip()
        if q:
            qs = qs.filter(
                Q(invoice_number__icontains=q) |
                Q(student__first_name__icontains=q) |
                Q(student__last_name__icontains=q)
            )
        inv_type = request.query_params.get('type', '').strip().upper()
        if inv_type in ('NEW', 'RENEWAL'):
            qs = qs.filter(invoice_type=inv_type)
        month = request.query_params.get('month', '').strip()
        if month:
            try:
                year, mo = month.split('-')
                qs = qs.filter(created_at__year=int(year), created_at__month=int(mo))
            except (ValueError, AttributeError):
                pass
        student_id = request.query_params.get('student_id', '').strip()
        if student_id:
            qs = qs.filter(student_id=student_id)
        return Response(InvoiceSerializer(qs, many=True).data)

    def retrieve(self, request, pk=None):
        invoice = get_object_or_404(self._qs(), pk=pk)
        return Response(InvoiceSerializer(invoice).data)

    @action(detail=True, methods=['get'], url_path='pdf')
    def pdf(self, request, pk=None):
        invoice = get_object_or_404(Invoice, pk=pk)
        try:
            from .invoice_pdf import generate_invoice_pdf
            pdf_bytes = generate_invoice_pdf(invoice.pk)
        except Exception as e:
            return Response({'detail': f'PDF generation failed: {e}'}, status=500)
        resp = HttpResponse(pdf_bytes, content_type='application/pdf')
        resp['Content-Disposition'] = (
            f'inline; filename="facture-{invoice.invoice_number}.pdf"'
        )
        return resp


class FinanceStatsView(APIView):
    """Restricted financial dashboard — only the designated super-admin can see this."""
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        today = date_module.today()

        # ── Invoice-based revenue ──────────────────────────────────────────
        invoices = Invoice.objects.filter(status=InvoiceStatus.PAID)

        total_revenue    = invoices.aggregate(t=Sum('total_amount'))['t'] or 0
        monthly_revenue  = invoices.filter(
            created_at__year=today.year, created_at__month=today.month,
        ).aggregate(t=Sum('total_amount'))['t'] or 0

        quarter_start_month = ((today.month - 1) // 3) * 3 + 1
        quarter_start = today.replace(month=quarter_start_month, day=1)
        quarterly_revenue = invoices.filter(
            created_at__date__gte=quarter_start
        ).aggregate(t=Sum('total_amount'))['t'] or 0

        total_invoices_this_month = invoices.filter(
            created_at__year=today.year, created_at__month=today.month,
        ).count()

        avg_invoice_value = invoices.aggregate(a=Avg('total_amount'))['a'] or 0

        renewal_count = invoices.filter(invoice_type=InvoiceType.RENEWAL).count()
        new_count     = invoices.filter(invoice_type=InvoiceType.NEW).count()

        # Revenue by type
        revenue_by_type = [
            {'type': 'NEW',     'label': 'Nouvelles inscriptions', 'revenue': invoices.filter(invoice_type=InvoiceType.NEW).aggregate(t=Sum('total_amount'))['t'] or 0},
            {'type': 'RENEWAL', 'label': 'Renouvellements',        'revenue': invoices.filter(invoice_type=InvoiceType.RENEWAL).aggregate(t=Sum('total_amount'))['t'] or 0},
        ]

        # Revenue trend (last 12 months) — Invoice.created_at
        months = [(today.replace(day=1) - relativedelta(months=i)) for i in range(11, -1, -1)]
        monthly_totals = {
            (row['yr'], row['mo']): row['total']
            for row in invoices.filter(created_at__date__gte=months[0])
                .annotate(yr=ExtractYear('created_at'), mo=ExtractMonth('created_at'))
                .values('yr', 'mo')
                .annotate(total=Sum('total_amount'))
        }
        revenue_trend = [
            {'month': m.strftime('%Y-%m'), 'revenue': monthly_totals.get((m.year, m.month), 0)}
            for m in months
        ]

        # Recent invoices (last 15)
        recent_invoices = []
        for inv in (
            invoices
            .select_related('student')
            .prefetch_related('lines__plan', 'lines__class_ref')
            .order_by('-created_at')[:15]
        ):
            subjects = ', '.join(l.class_ref.name for l in inv.lines.all()[:3])
            if inv.lines.count() > 3:
                subjects += '…'
            recent_invoices.append({
                'id':             inv.pk,
                'invoice_number': inv.invoice_number,
                'student_name':   inv.student.full_name,
                'invoice_type':   inv.invoice_type,
                'subjects':       subjects,
                'lines_count':    inv.lines.count(),
                'total_amount':   inv.total_amount,
                'created_at':     inv.created_at,
            })

        # ── StudentPlan-based stats (not from invoices) ────────────────────
        sold = StudentPlan.objects.select_related(
            'plan', 'class_ref__teacher', 'class_ref__speciality', 'student__user',
        )
        total_subscriptions  = sold.count()
        active_subscriptions = sold.filter(status=StudentPlanStatus.ACTIVE).count()

        revenue_by_speciality = [
            {'speciality': row['class_ref__speciality__name'] or row['class_ref__name'], 'revenue': row['total']}
            for row in sold.values('class_ref__speciality__name', 'class_ref__name')
                .annotate(total=Sum('plan__price')).order_by('-total')
        ]

        level_names = dict(SchoolLevel.choices)
        revenue_by_level = [
            {'level': level_names.get(row['class_ref__level'], row['class_ref__level']), 'revenue': row['total']}
            for row in sold.values('class_ref__level').annotate(total=Sum('plan__price')).order_by('-total')
        ]

        revenue_by_plan = [
            {
                'plan_name': row['plan__name'],
                'sessions':  row['plan__sessions'],
                'revenue':   row['total'],
                'count':     row['cnt'],
            }
            for row in sold.values('plan__name', 'plan__sessions')
                .annotate(total=Sum('plan__price'), cnt=Count('id'))
                .order_by('-total')
        ]

        top_teachers = [
            {
                'teacher_name':  f"{row['class_ref__teacher__first_name']} {row['class_ref__teacher__last_name']}",
                'speciality':    row['class_ref__teacher__speciality'],
                'student_count': row['student_count'],
                'revenue':       row['revenue'],
            }
            for row in sold.filter(class_ref__teacher__isnull=False)
                .values(
                    'class_ref__teacher__id', 'class_ref__teacher__first_name',
                    'class_ref__teacher__last_name', 'class_ref__teacher__speciality',
                )
                .annotate(revenue=Sum('plan__price'), student_count=Count('student', distinct=True))
                .order_by('-revenue')[:10]
        ]

        # Recent transactions (kept for backward compat)
        recent_transactions = [
            {
                'student_name':  sp.student.full_name,
                'class_name':    sp.class_ref.name,
                'plan_name':     sp.plan.name,
                'plan_sessions': sp.total_sessions,
                'price':         sp.plan.price,
                'date_assigned': sp.start_date,
                'status':        sp.status,
            }
            for sp in sold.order_by('-start_date', '-created_at')[:20]
        ]

        return Response({
            'total_revenue':             total_revenue,
            'monthly_revenue':           monthly_revenue,
            'quarterly_revenue':         quarterly_revenue,
            'total_invoices_this_month': total_invoices_this_month,
            'avg_invoice_value':         avg_invoice_value,
            'total_subscriptions':       total_subscriptions,
            'active_subscriptions':      active_subscriptions,
            'renewal_count':             renewal_count,
            'new_count':                 new_count,
            'revenue_by_type':           revenue_by_type,
            'revenue_by_speciality':     revenue_by_speciality,
            'revenue_by_level':          revenue_by_level,
            'revenue_by_plan':           revenue_by_plan,
            'revenue_trend':             revenue_trend,
            'top_teachers':              top_teachers,
            'recent_transactions':       recent_transactions,
            'recent_invoices':           recent_invoices,
        })
