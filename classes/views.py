from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import ViewSet

from accounts.permissions import IsAdmin, IsTeacher, IsStudent, IsAdminOrTeacher
from rest_framework.permissions import IsAuthenticated
from people.models import Student, Teacher

from .models import Class, Schedule, CancelledSession, DAY_CHOICES
from .serializers import (
    ClassListSerializer, ClassDetailSerializer, ClassWriteSerializer,
    ScheduleSerializer, ScheduleWriteSerializer,
    CancelledSessionSerializer, TodaySessionSerializer,
    TimetableSlotSerializer, TimetableWriteSerializer,
    StudentBriefSerializer,
)


# ── Session cancellation ──────────────────────────────────────────────────────

class ScheduleCancelView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        schedule = get_object_or_404(
            Schedule.objects.select_related('class_ref__teacher'), pk=pk
        )
        is_admin = request.user.role == 'ADMIN'

        if not is_admin:
            teacher = getattr(request.user, 'teacher_profile', None)
            if not teacher or schedule.class_ref.teacher_id != teacher.id:
                return Response({'detail': 'غير مصرح لك بالوصول إلى هذه الصفحة'}, status=403)

        cancel_date = request.data.get('date')
        reason = request.data.get('reason', '')

        if not cancel_date:
            return Response({'detail': 'التاريخ مطلوب.'}, status=400)

        try:
            CancelledSession.objects.create(
                schedule=schedule,
                date=cancel_date,
                reason=reason,
                cancelled_by=request.user,
            )
        except Exception:
            return Response(
                {'detail': 'تم إلغاء هذه الحصة مسبقًا في هذا التاريخ.'},
                status=400,
            )

        from notifications.models import Notification
        cls = schedule.class_ref
        reason_part = f' السبب: {reason}' if reason else ''
        students = cls.students.select_related('user').all()
        Notification.objects.bulk_create([
            Notification(
                recipient=student.user,
                type=Notification.SESSION_CANCELLED,
                title=f'تم إلغاء حصة {cls.name}',
                message=f'تم إلغاء حصة {cls.name} بتاريخ {cancel_date}.{reason_part}',
            )
            for student in students
            if student.user is not None
        ])

        return Response(
            {'detail': f'تم إلغاء الحصة وإشعار {students.count()} تلميذ بذلك.'},
            status=status.HTTP_201_CREATED,
        )


# ── Class ViewSet ──────────────────────────────────────────────────────────────

class ClassViewSet(ViewSet):

    def get_permissions(self):
        if self.action in ('list', 'retrieve', 'today', 'my_classes', 'students_for_attendance'):
            return [IsAuthenticated()]
        return [IsAdmin()]

    def list(self, request):
        qs = _class_qs()
        return Response(ClassListSerializer(qs, many=True).data)

    def create(self, request):
        ser = ClassWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        cls = ser.save()
        return Response(ClassDetailSerializer(cls).data, status=status.HTTP_201_CREATED)

    def retrieve(self, request, pk=None):
        cls = get_object_or_404(_class_qs(), pk=pk)
        return Response(ClassDetailSerializer(cls).data)

    def partial_update(self, request, pk=None):
        cls = get_object_or_404(_class_qs(), pk=pk)
        self.check_permissions(request)
        ser = ClassWriteSerializer(cls, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ClassDetailSerializer(cls).data)

    def destroy(self, request, pk=None):
        cls = get_object_or_404(Class, pk=pk)
        self.check_permissions(request)
        cls.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'], url_path='add-students', permission_classes=[IsAdmin])
    def add_students(self, request, pk=None):
        cls = get_object_or_404(Class, pk=pk)
        ids = request.data.get('student_ids', [])
        students = Student.objects.filter(pk__in=ids)
        cls.students.add(*students)
        return Response(ClassDetailSerializer(cls).data)

    @action(detail=True, methods=['post'], url_path='remove-student', permission_classes=[IsAdmin])
    def remove_student(self, request, pk=None):
        cls = get_object_or_404(Class, pk=pk)
        student_id = request.data.get('student_id')
        cls.students.remove(student_id)
        return Response(ClassDetailSerializer(cls).data)

    @action(detail=False, methods=['get'], url_path='today', permission_classes=[IsAdmin])
    def today(self, request):
        today = timezone.now().date()
        weekday = today.weekday()
        schedules = (
            Schedule.objects
            .filter(day_of_week=weekday)
            .select_related('class_ref__teacher')
            .prefetch_related('cancellations')
            .order_by('start_time')
        )
        data = TodaySessionSerializer(schedules, many=True, context={'date': today}).data
        return Response(data)

    @action(detail=False, methods=['get'], url_path='my-classes', permission_classes=[IsTeacher])
    def my_classes(self, request):
        try:
            teacher = request.user.teacher_profile
        except Teacher.DoesNotExist:
            return Response([], status=status.HTTP_200_OK)
        qs = _class_qs().filter(teacher=teacher)
        return Response(ClassDetailSerializer(qs, many=True).data)

    @action(detail=True, methods=['get'], url_path='students-for-attendance', permission_classes=[IsAdminOrTeacher])
    def students_for_attendance(self, request, pk=None):
        cls = get_object_or_404(Class, pk=pk)

        if request.user.role == 'TEACHER':
            teacher = getattr(request.user, 'teacher_profile', None)
            if not teacher or cls.teacher_id != teacher.id:
                return Response({'detail': 'غير مصرح لك بالوصول إلى هذه الصفحة'}, status=403)
        elif request.user.role != 'ADMIN':
            return Response({'detail': 'غير مصرح لك بالوصول إلى هذه الصفحة'}, status=403)

        # Teachers always see every enrolled student, regardless of plan status (debt is allowed).
        return Response({
            'students': StudentBriefSerializer(cls.students.all(), many=True).data,
            'hidden_count': 0,
        })


# ── Schedule CRUD inside a class ───────────────────────────────────────────────

class ClassScheduleView(APIView):
    permission_classes = [IsAdmin]

    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated()]
        return [IsAdmin()]

    def get(self, request, class_id):
        cls = get_object_or_404(Class, pk=class_id)
        return Response(ScheduleSerializer(cls.schedules.all(), many=True).data)

    def post(self, request, class_id):
        cls = get_object_or_404(Class, pk=class_id)
        ser = ScheduleWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        schedule = ser.save(class_ref=cls)
        return Response(ScheduleSerializer(schedule).data, status=status.HTTP_201_CREATED)


class ScheduleDetailView(APIView):
    permission_classes = [IsAdmin]

    def put(self, request, pk):
        schedule = get_object_or_404(Schedule, pk=pk)
        ser = ScheduleWriteSerializer(schedule, data=request.data, partial=False)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ScheduleSerializer(schedule).data)

    def delete(self, request, pk):
        schedule = get_object_or_404(Schedule, pk=pk)
        schedule.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ── Student schedule view ──────────────────────────────────────────────────────

class MyScheduleView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        try:
            student = request.user.student_profile
        except Student.DoesNotExist:
            return Response([], status=status.HTTP_200_OK)

        schedules = (
            Schedule.objects
            .filter(class_ref__students=student)
            .select_related('class_ref__teacher')
            .prefetch_related('cancellations')
            .order_by('day_of_week', 'start_time')
        )
        today = timezone.now().date()
        return Response(TodaySessionSerializer(
            schedules, many=True, context={'date': today, 'student': student}
        ).data)


# ── Timetable CRUD (FIX 5) ─────────────────────────────────────────────────────

class TimetableView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        schedules = (
            Schedule.objects
            .select_related('class_ref__teacher')
            .order_by('day_of_week', 'start_time')
        )
        return Response(TimetableSlotSerializer(schedules, many=True).data)

    def post(self, request):
        ser = TimetableWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        sched = ser.save()
        sched.refresh_from_db()
        sched.class_ref  # pre-fetch
        return Response(
            TimetableSlotSerializer(
                Schedule.objects.select_related('class_ref__teacher').get(pk=sched.pk)
            ).data,
            status=status.HTTP_201_CREATED,
        )


class TimetableDetailView(APIView):
    permission_classes = [IsAdmin]

    def put(self, request, pk):
        sched = get_object_or_404(Schedule, pk=pk)
        ser = TimetableWriteSerializer(sched, data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(
            TimetableSlotSerializer(
                Schedule.objects.select_related('class_ref__teacher').get(pk=sched.pk)
            ).data
        )

    def delete(self, request, pk):
        get_object_or_404(Schedule, pk=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _class_qs():
    return (
        Class.objects
        .select_related('teacher')
        .prefetch_related('schedules', 'students')
    )
