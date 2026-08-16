import secrets
import string
from datetime import date
from decimal import Decimal
from django.db import transaction
from rest_framework import serializers
from accounts.models import User, UserRole
from classes.models import Class
from .models import (
    Teacher, Student, Plan, StudentPlan, StudentPlanStatus,
    Invoice, InvoiceLine, InvoiceType, InvoiceStatus,
    Payment, PaymentMethod,
)


def _generate_password(length=12):
    alphabet = string.ascii_letters + string.digits + '!@#$'
    return ''.join(secrets.choice(alphabet) for _ in range(length))


# ── Plan ────────────────────────────────────────────────────────────────────────

class PlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plan
        fields = ['id', 'name', 'sessions', 'price', 'created_at']
        read_only_fields = ['id', 'created_at']


# ── StudentPlan ─────────────────────────────────────────────────────────────────

class StudentPlanSerializer(serializers.ModelSerializer):
    plan_name     = serializers.CharField(source='plan.name', read_only=True)
    plan_sessions = serializers.IntegerField(source='plan.sessions', read_only=True)
    plan_price    = serializers.CharField(source='plan.price', read_only=True)
    class_id      = serializers.IntegerField(source='class_ref.id', read_only=True)
    class_name    = serializers.CharField(source='class_ref.name', read_only=True)

    class Meta:
        model = StudentPlan
        fields = [
            'id', 'class_id', 'class_name',
            'plan', 'plan_name', 'plan_sessions', 'plan_price',
            'remaining_sessions', 'total_sessions', 'debt_deducted',
            'status', 'start_date', 'completed_at', 'created_at',
        ]
        read_only_fields = ['id', 'status', 'completed_at', 'debt_deducted', 'created_at']


class StudentPlanWriteSerializer(serializers.Serializer):
    """Used for single assign-plan and renew-plan (backward compat)."""
    class_id = serializers.PrimaryKeyRelatedField(queryset=Class.objects.all(), source='class_ref')
    plan_id  = serializers.PrimaryKeyRelatedField(queryset=Plan.objects.all(), source='plan')

    def validate(self, data):
        data.setdefault('start_date', date.today())
        return data


class BatchPlanItemSerializer(serializers.Serializer):
    """One item in a batch assign-plans / renew-plans request."""
    class_id = serializers.PrimaryKeyRelatedField(queryset=Class.objects.all(), source='class_ref')
    plan_id  = serializers.PrimaryKeyRelatedField(queryset=Plan.objects.all(), source='plan')


# ── Invoice ──────────────────────────────────────────────────────────────────

class InvoiceLineSerializer(serializers.ModelSerializer):
    class_name  = serializers.CharField(source='class_ref.name', read_only=True)
    plan_name   = serializers.CharField(source='plan.name', read_only=True)
    class_level = serializers.CharField(source='class_ref.level', read_only=True)

    class Meta:
        model  = InvoiceLine
        fields = [
            'id', 'class_ref', 'class_name', 'class_level',
            'plan', 'plan_name',
            'sessions', 'debt_deducted', 'net_sessions',
            'unit_price', 'total_price',
        ]


class InvoiceSerializer(serializers.ModelSerializer):
    student_name    = serializers.CharField(source='student.full_name', read_only=True)
    student_level   = serializers.CharField(source='student.level', read_only=True)
    student_phone   = serializers.CharField(source='student.parent_phone', read_only=True)
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True)
    lines           = InvoiceLineSerializer(many=True, read_only=True)
    lines_count     = serializers.SerializerMethodField()

    class Meta:
        model  = Invoice
        fields = [
            'id', 'invoice_number', 'student', 'student_name', 'student_level', 'student_phone',
            'invoice_type', 'status',
            'subtotal', 'debt_deducted_total', 'total_amount',
            'created_by', 'created_by_name', 'created_at', 'notes',
            'lines', 'lines_count',
        ]
        read_only_fields = ['id', 'invoice_number', 'created_at']

    def get_lines_count(self, obj):
        return obj.lines.count()


# ── Teacher ─────────────────────────────────────────────────────────────────────

class TeacherReadSerializer(serializers.ModelSerializer):
    email    = serializers.EmailField(source='user.email', read_only=True)
    user_id  = serializers.IntegerField(source='user.id', read_only=True)
    full_name = serializers.ReadOnlyField()

    class Meta:
        model = Teacher
        fields = ['id', 'user_id', 'email', 'first_name', 'last_name',
                  'full_name', 'phone', 'speciality', 'created_at']


class TeacherCreateSerializer(serializers.Serializer):
    email      = serializers.EmailField()
    first_name = serializers.CharField(max_length=100)
    last_name  = serializers.CharField(max_length=100)
    phone      = serializers.CharField(max_length=20)
    speciality = serializers.CharField(max_length=150)

    def validate_email(self, value):
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError('يوجد مستخدم مسجل بهذا البريد الإلكتروني من قبل.')
        return value

    @transaction.atomic
    def create(self, validated_data):
        password = _generate_password()
        user = User.objects.create_user(
            email=validated_data['email'],
            password=password,
            first_name=validated_data['first_name'],
            last_name=validated_data['last_name'],
            role=UserRole.TEACHER,
        )
        teacher = Teacher.objects.create(
            user=user,
            first_name=validated_data['first_name'],
            last_name=validated_data['last_name'],
            phone=validated_data['phone'],
            speciality=validated_data['speciality'],
        )
        teacher._plain_password = password
        return teacher


class TeacherUpdateSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=False)

    class Meta:
        model = Teacher
        fields = ['first_name', 'last_name', 'phone', 'speciality', 'email']

    def validate_email(self, value):
        if User.objects.filter(email=value).exclude(pk=self.instance.user_id).exists():
            raise serializers.ValidationError('هذا البريد الإلكتروني مستخدم من قبل.')
        return value

    @transaction.atomic
    def update(self, instance, validated_data):
        email = validated_data.pop('email', None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        if email:
            instance.user.email = email
            instance.user.first_name = validated_data.get('first_name', instance.first_name)
            instance.user.last_name  = validated_data.get('last_name',  instance.last_name)
            instance.user.save(update_fields=['email', 'first_name', 'last_name'])
        return instance


# ── Student ─────────────────────────────────────────────────────────────────────

class EnrolledClassSerializer(serializers.ModelSerializer):
    speciality_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = Class
        fields = ['id', 'name', 'level', 'speciality_id']


class StudentReadSerializer(serializers.ModelSerializer):
    email        = serializers.SerializerMethodField()
    user_id      = serializers.SerializerMethodField()
    has_account  = serializers.SerializerMethodField()
    full_name    = serializers.ReadOnlyField()
    active_plan  = StudentPlanSerializer(read_only=True)
    plans        = StudentPlanSerializer(many=True, read_only=True)
    enrolled_classes = EnrolledClassSerializer(many=True, read_only=True)
    level_display = serializers.CharField(source='level', read_only=True)

    class Meta:
        model = Student
        fields = ['id', 'user_id', 'email', 'has_account', 'first_name', 'last_name', 'full_name',
                  'student_phone', 'parent_phone', 'optional_phone',
                  'level', 'level_display', 'is_active', 'active_plan', 'plans',
                  'enrolled_classes', 'created_at']

    def get_email(self, obj):
        return obj.user.email if obj.user else None

    def get_user_id(self, obj):
        return obj.user.id if obj.user else None

    def get_has_account(self, obj):
        return obj.user is not None


class StudentPlanInputSerializer(serializers.Serializer):
    """One plan row for a class, used during student creation."""
    class_id = serializers.PrimaryKeyRelatedField(queryset=Class.objects.all(), source='class_ref')
    plan_id  = serializers.PrimaryKeyRelatedField(queryset=Plan.objects.all(), source='plan')


class StudentCreateSerializer(serializers.Serializer):
    email          = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    first_name     = serializers.CharField(max_length=100)
    last_name      = serializers.CharField(max_length=100)
    student_phone  = serializers.CharField(max_length=20, required=False, allow_blank=True)
    parent_phone   = serializers.CharField(max_length=20)
    optional_phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    level          = serializers.CharField(max_length=200)
    class_ids      = serializers.PrimaryKeyRelatedField(queryset=Class.objects.all(), many=True, required=False)
    plans          = StudentPlanInputSerializer(many=True, required=False)

    def validate_email(self, value):
        if not value:
            return value
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError('يوجد مستخدم مسجل بهذا البريد الإلكتروني من قبل.')
        return value

    @transaction.atomic
    def create(self, validated_data):
        classes    = validated_data.pop('class_ids', [])
        plans_data = validated_data.pop('plans', [])
        email      = validated_data.pop('email', None) or ''

        user = None
        plain_password = None
        if email:
            plain_password = _generate_password()
            user = User.objects.create_user(
                email=email,
                password=plain_password,
                first_name=validated_data['first_name'],
                last_name=validated_data['last_name'],
                role=UserRole.STUDENT,
            )

        student = Student.objects.create(
            user=user,
            first_name=validated_data['first_name'],
            last_name=validated_data['last_name'],
            student_phone=validated_data.get('student_phone', ''),
            parent_phone=validated_data['parent_phone'],
            optional_phone=validated_data.get('optional_phone', ''),
            level=validated_data['level'],
        )
        for cls in classes:
            cls.students.add(student)
        created_sps = []
        for pd in plans_data:
            sp = StudentPlan.objects.create(
                student=student,
                class_ref=pd['class_ref'],
                plan=pd['plan'],
                start_date=date.today(),
            )
            created_sps.append(sp)
        student._created_sps = created_sps
        student._plain_password = plain_password
        return student


class StudentUpdateSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=False)

    class Meta:
        model = Student
        fields = ['first_name', 'last_name', 'student_phone', 'parent_phone',
                  'optional_phone', 'level', 'email']

    def validate_email(self, value):
        qs = User.objects.filter(email=value)
        if self.instance.user_id:
            qs = qs.exclude(pk=self.instance.user_id)
        if qs.exists():
            raise serializers.ValidationError('هذا البريد الإلكتروني مستخدم من قبل.')
        return value

    @transaction.atomic
    def update(self, instance, validated_data):
        email = validated_data.pop('email', None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        if email and instance.user:
            instance.user.email = email
            instance.user.first_name = validated_data.get('first_name', instance.first_name)
            instance.user.last_name  = validated_data.get('last_name',  instance.last_name)
            instance.user.save(update_fields=['email', 'first_name', 'last_name'])
        return instance


class StudentCreateAccountSerializer(serializers.Serializer):
    email    = serializers.EmailField()
    password = serializers.CharField(required=False, allow_blank=True)

    def validate_email(self, value):
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError('يوجد مستخدم مسجل بهذا البريد الإلكتروني من قبل.')
        return value

    @transaction.atomic
    def create(self, validated_data):
        student = self.context['student']
        password = validated_data.get('password') or _generate_password()
        user = User.objects.create_user(
            email=validated_data['email'],
            password=password,
            first_name=student.first_name,
            last_name=student.last_name,
            role=UserRole.STUDENT,
        )
        student.user = user
        student.save(update_fields=['user'])
        student._plain_password = password
        return student


# ── Payment ─────────────────────────────────────────────────────────────────────

# Model choices carry French labels like the rest of the models; the UI and the
# receipt are Arabic-only, so the Arabic label lives here.
PAYMENT_METHOD_AR = [
    (PaymentMethod.CASH,     'نقدًا'),
    (PaymentMethod.TRANSFER, 'تحويل بنكي'),
    (PaymentMethod.CHEQUE,   'شيك'),
]


class PaymentSerializer(serializers.ModelSerializer):
    method_display  = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            'id', 'receipt_number', 'student', 'amount', 'paid_at',
            'method', 'method_display', 'note', 'created_by', 'created_by_name', 'created_at',
        ]
        read_only_fields = ['id', 'receipt_number', 'student', 'created_by', 'created_at']

    def get_method_display(self, obj):
        return dict(PAYMENT_METHOD_AR).get(obj.method, obj.method)

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return None
        return obj.created_by.full_name or obj.created_by.email


class PaymentCreateSerializer(serializers.Serializer):
    """Validates a new payment. The student is taken from the URL, never the body."""
    amount = serializers.DecimalField(max_digits=10, decimal_places=2)
    method = serializers.ChoiceField(choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    note   = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_amount(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError('يجب أن يكون المبلغ أكبر من صفر.')
        return value

    def validate(self, attrs):
        student = self.context['student']
        if not student.plans.exists():
            raise serializers.ValidationError(
                {'amount': 'لا يمكن تسجيل دفعة لتلميذ بدون اشتراك.'}
            )
        return attrs
