from rest_framework import serializers
from core.models import Speciality
from people.models import Teacher, Student
from people.serializers import TeacherReadSerializer
from .models import Class, Schedule, CancelledSession, DAY_CHOICES


class ScheduleSerializer(serializers.ModelSerializer):
    day_name = serializers.SerializerMethodField()

    class Meta:
        model = Schedule
        fields = ['id', 'class_ref', 'day_of_week', 'day_name', 'start_time', 'end_time', 'room']
        read_only_fields = ['id']

    def get_day_name(self, obj):
        return dict(DAY_CHOICES).get(obj.day_of_week, '')


class ScheduleWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Schedule
        fields = ['day_of_week', 'start_time', 'end_time', 'room']

    def validate(self, data):
        start = data.get('start_time')
        end = data.get('end_time')
        if start and end and start >= end:
            raise serializers.ValidationError({'end_time': 'يجب أن يكون وقت الانتهاء بعد وقت البدء.'})
        return data


class StudentBriefSerializer(serializers.ModelSerializer):
    full_name = serializers.ReadOnlyField()
    level_display = serializers.CharField(source='level', read_only=True)

    class Meta:
        model = Student
        fields = ['id', 'full_name', 'level', 'level_display', 'student_phone']


class ClassListSerializer(serializers.ModelSerializer):
    teacher_name    = serializers.SerializerMethodField()
    teacher_id      = serializers.IntegerField(source='teacher.id', read_only=True, default=None)
    speciality_id   = serializers.IntegerField(read_only=True)
    speciality_name = serializers.CharField(source='speciality.name', read_only=True, default=None)
    student_count   = serializers.ReadOnlyField()
    level_display   = serializers.CharField(source='level', read_only=True)
    schedules       = ScheduleSerializer(many=True, read_only=True)

    class Meta:
        model = Class
        fields = ['id', 'name', 'level', 'level_display', 'speciality_id', 'speciality_name',
                  'teacher_id', 'teacher_name', 'student_count', 'color', 'schedules', 'created_at']

    def get_teacher_name(self, obj):
        return obj.teacher.full_name if obj.teacher else None


class ClassDetailSerializer(ClassListSerializer):
    students = serializers.SerializerMethodField()
    teacher_detail = TeacherReadSerializer(source='teacher', read_only=True)

    class Meta(ClassListSerializer.Meta):
        fields = ClassListSerializer.Meta.fields + ['students', 'teacher_detail']

    def get_students(self, obj):
        return StudentBriefSerializer(obj.students.all(), many=True).data


class ClassWriteSerializer(serializers.ModelSerializer):
    teacher_id    = serializers.PrimaryKeyRelatedField(
        queryset=Teacher.objects.all(), source='teacher', required=False, allow_null=True
    )
    speciality_id = serializers.PrimaryKeyRelatedField(
        queryset=Speciality.objects.all(), source='speciality', required=False, allow_null=True
    )
    student_ids   = serializers.PrimaryKeyRelatedField(
        queryset=Student.objects.all(), source='students', many=True, required=False
    )

    class Meta:
        model = Class
        fields = ['name', 'level', 'speciality_id', 'teacher_id', 'student_ids', 'color']

    def create(self, validated_data):
        students = validated_data.pop('students', [])
        cls = Class.objects.create(**validated_data)
        cls.students.set(students)
        return cls

    def update(self, instance, validated_data):
        students = validated_data.pop('students', None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        if students is not None:
            instance.students.set(students)
        return instance


class CancelledSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = CancelledSession
        fields = ['id', 'schedule', 'date', 'reason', 'cancelled_by', 'created_at']
        read_only_fields = ['id', 'cancelled_by', 'created_at']


# ── Today / schedule view serializers ──────────────────────────────────────────

class TodaySessionSerializer(serializers.ModelSerializer):
    """A schedule slot enriched with class + teacher info for the Today view."""
    class_name    = serializers.CharField(source='class_ref.name')
    class_id      = serializers.IntegerField(source='class_ref.id')
    class_color   = serializers.CharField(source='class_ref.color')
    level         = serializers.CharField(source='class_ref.level')
    level_display = serializers.SerializerMethodField()
    teacher_name  = serializers.SerializerMethodField()
    student_count = serializers.IntegerField(source='class_ref.student_count')
    day_name      = serializers.SerializerMethodField()
    is_cancelled  = serializers.SerializerMethodField()
    expired_plan_count = serializers.SerializerMethodField()
    plan_expired  = serializers.SerializerMethodField()
    remaining_sessions = serializers.SerializerMethodField()

    class Meta:
        model = Schedule
        fields = ['id', 'class_id', 'class_name', 'class_color', 'level', 'level_display',
                  'teacher_name', 'student_count', 'day_of_week', 'day_name',
                  'start_time', 'end_time', 'room', 'is_cancelled',
                  'expired_plan_count', 'plan_expired', 'remaining_sessions']

    def get_day_name(self, obj):
        return dict(DAY_CHOICES).get(obj.day_of_week, '')

    def get_level_display(self, obj):
        return obj.class_ref.level

    def get_teacher_name(self, obj):
        return obj.class_ref.teacher.full_name if obj.class_ref.teacher else None

    def get_is_cancelled(self, obj):
        date = self.context.get('date')
        if date:
            return obj.cancellations.filter(date=date).exists()
        return False

    def get_expired_plan_count(self, obj):
        from people.models import StudentPlanStatus
        return obj.class_ref.student_plans.filter(status=StudentPlanStatus.EXPIRED).count()

    def get_plan_expired(self, obj):
        from people.models import StudentPlanStatus
        student = self.context.get('student')
        if not student:
            return False
        return obj.class_ref.student_plans.filter(
            student=student, status=StudentPlanStatus.EXPIRED
        ).exists()

    def get_remaining_sessions(self, obj):
        student = self.context.get('student')
        if not student:
            return None
        plan = obj.class_ref.student_plans.filter(student=student).first()
        if not plan:
            return None
        return plan.remaining_sessions


# ── Timetable serializers ───────────────────────────────────────────────────────

class TimetableSlotSerializer(serializers.ModelSerializer):
    """Full schedule slot with class and teacher info — for the admin timetable view."""
    class_name    = serializers.CharField(source='class_ref.name', read_only=True)
    class_id      = serializers.IntegerField(source='class_ref.id', read_only=True)
    class_color   = serializers.CharField(source='class_ref.color', read_only=True)
    level         = serializers.CharField(source='class_ref.level', read_only=True)
    level_display = serializers.SerializerMethodField()
    teacher_name  = serializers.SerializerMethodField()
    day_name      = serializers.SerializerMethodField()

    class Meta:
        model = Schedule
        fields = [
            'id', 'class_id', 'class_ref', 'class_name', 'class_color',
            'level', 'level_display', 'teacher_name',
            'day_of_week', 'day_name', 'start_time', 'end_time', 'room',
        ]

    def get_day_name(self, obj):
        return dict(DAY_CHOICES).get(obj.day_of_week, '')

    def get_level_display(self, obj):
        return obj.class_ref.level

    def get_teacher_name(self, obj):
        return obj.class_ref.teacher.full_name if obj.class_ref.teacher else None


class TimetableWriteSerializer(serializers.ModelSerializer):
    class_ref = serializers.PrimaryKeyRelatedField(queryset=Class.objects.all())

    class Meta:
        model = Schedule
        fields = ['class_ref', 'day_of_week', 'start_time', 'end_time', 'room']

    def validate(self, data):
        start = data.get('start_time')
        end = data.get('end_time')
        if start and end and start >= end:
            raise serializers.ValidationError({'end_time': 'يجب أن يكون وقت الانتهاء بعد وقت البدء.'})
        return data
