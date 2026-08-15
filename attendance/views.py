from datetime import date as today_date
from django.db import transaction
from django.db.models import Count, Q
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from accounts.permissions import IsAdminOrTeacher, IsStudent
from classes.models import Class, Schedule
from people.models import Student
from .models import Attendance
from .serializers import AttendanceSerializer, MarkAttendanceSerializer


class MarkAttendanceView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrTeacher]

    @transaction.atomic
    def post(self, request):
        serializer = MarkAttendanceSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        class_id = data['class_id']
        mark_date = data['date']
        records = data['records']
        is_admin = request.user.role == 'ADMIN'

        try:
            cls = Class.objects.get(pk=class_id)
        except Class.DoesNotExist:
            return Response({'detail': 'لم يتم العثور على القسم.'}, status=404)

        if not is_admin:
            teacher_profile = getattr(request.user, 'teacher_profile', None)
            if not teacher_profile or cls.teacher_id != teacher_profile.id:
                return Response(
                    {'detail': 'لا يمكنك تسجيل الحضور إلا لأقسامك الخاصة.'},
                    status=403,
                )
            if Attendance.objects.filter(class_ref=cls, date=mark_date).exists():
                return Response(
                    {'detail': 'تم تسجيل الحضور مسبقًا لهذا القسم في هذا التاريخ.'},
                    status=400,
                )

        created_count, updated_count = 0, 0
        for record in records:
            try:
                student = Student.objects.get(pk=record['student_id'])
            except Student.DoesNotExist:
                continue

            new_status = record['status']
            old_status = None

            if is_admin:
                previous = Attendance.objects.filter(
                    class_ref=cls, date=mark_date, student=student
                ).first()
                old_status = previous.status if previous else None
                _, was_created = Attendance.objects.update_or_create(
                    class_ref=cls,
                    date=mark_date,
                    student=student,
                    defaults={'status': new_status, 'marked_by': request.user},
                )
                if was_created:
                    created_count += 1
                else:
                    updated_count += 1
            else:
                Attendance.objects.create(
                    class_ref=cls,
                    date=mark_date,
                    student=student,
                    status=new_status,
                    marked_by=request.user,
                )
                created_count += 1

            adjust_sessions(student, cls, old_status, new_status)

        return Response(
            {'created': created_count, 'updated': updated_count},
            status=status.HTTP_201_CREATED,
        )


class AttendanceListView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrTeacher]

    def get(self, request):
        qs = Attendance.objects.select_related(
            'student', 'class_ref', 'marked_by'
        ).all()

        if request.user.role == 'TEACHER':
            teacher = getattr(request.user, 'teacher_profile', None)
            qs = qs.filter(class_ref__teacher=teacher) if teacher else qs.none()

        class_id = request.query_params.get('class_id')
        date_param = request.query_params.get('date')
        date_from = request.query_params.get('date_from')
        date_to = request.query_params.get('date_to')
        student_id = request.query_params.get('student_id')

        if class_id:
            qs = qs.filter(class_ref_id=class_id)
        if date_param:
            qs = qs.filter(date=date_param)
        if date_from:
            qs = qs.filter(date__gte=date_from)
        if date_to:
            qs = qs.filter(date__lte=date_to)
        if student_id:
            qs = qs.filter(student_id=student_id)

        return Response(AttendanceSerializer(qs[:500], many=True).data)

    @transaction.atomic
    def patch(self, request):
        if request.user.role != 'ADMIN':
            return Response({'detail': 'هذا الإجراء مخصص للإدارة فقط.'}, status=403)
        pk = request.data.get('id')
        new_status = request.data.get('status')
        if not pk or not new_status:
            return Response({'detail': 'المعرف والحالة مطلوبان.'}, status=400)
        try:
            att = Attendance.objects.select_related(
                'student', 'class_ref', 'marked_by'
            ).get(pk=pk)
        except Attendance.DoesNotExist:
            return Response({'detail': 'العنصر غير موجود.'}, status=404)
        old_status = att.status
        att.status = new_status
        att.marked_by = request.user
        att.save()
        adjust_sessions(att.student, att.class_ref, old_status, new_status)
        return Response(AttendanceSerializer(att).data)


class MyAttendanceView(APIView):
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request):
        student = getattr(request.user, 'student_profile', None)
        if not student:
            return Response({'detail': 'لم يتم العثور على ملف التلميذ.'}, status=404)

        qs = Attendance.objects.select_related('class_ref').filter(
            student=student
        ).order_by('-date')

        month = request.query_params.get('month')
        if month:
            try:
                year, m = month.split('-')
                qs = qs.filter(date__year=year, date__month=m)
            except ValueError:
                pass

        return Response(AttendanceSerializer(qs, many=True).data)


class AttendanceStatsView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrTeacher]

    def get(self, request):
        today = today_date.today()
        year, month = today.year, today.month

        month_param = request.query_params.get('month')
        if month_param:
            try:
                year, month = map(int, month_param.split('-'))
            except ValueError:
                pass

        classes_qs = Class.objects.all()
        if request.user.role == 'TEACHER':
            teacher = getattr(request.user, 'teacher_profile', None)
            classes_qs = classes_qs.filter(teacher=teacher) if teacher else Class.objects.none()

        class_stats = []
        for cls in classes_qs:
            agg = Attendance.objects.filter(
                class_ref=cls, date__year=year, date__month=month
            ).aggregate(
                total=Count('id'),
                present=Count('id', filter=Q(status='PRESENT')),
                absent=Count('id', filter=Q(status='ABSENT')),
                late=Count('id', filter=Q(status='LATE')),
            )
            total = agg['total']
            rate = round(agg['present'] / total * 100, 1) if total > 0 else None
            class_stats.append({
                'class_id': cls.id,
                'class_name': cls.name,
                'class_color': cls.color,
                'level_display': cls.get_level_display(),
                'total': total,
                'present': agg['present'],
                'absent': agg['absent'],
                'late': agg['late'],
                'rate': rate,
            })

        absence_qs = Attendance.objects.filter(
            status='ABSENT', date__year=year, date__month=month
        )
        if request.user.role == 'TEACHER':
            teacher = getattr(request.user, 'teacher_profile', None)
            absence_qs = absence_qs.filter(class_ref__teacher=teacher) if teacher else absence_qs.none()

        top_rows = (
            absence_qs
            .values(
                'student__id', 'student__first_name',
                'student__last_name', 'student__level',
            )
            .annotate(absence_count=Count('id'))
            .order_by('-absence_count')[:5]
        )

        top_ids = [r['student__id'] for r in top_rows]
        totals_map = dict(
            Attendance.objects
            .filter(student__id__in=top_ids, date__year=year, date__month=month)
            .values('student__id')
            .annotate(t=Count('id'))
            .values_list('student__id', 't')
        )

        from people.models import SchoolLevel
        level_map = dict(SchoolLevel.choices)
        top_absentees = []
        for row in top_rows:
            sid = row['student__id']
            total_s = totals_map.get(sid, 0)
            absence_count = row['absence_count']
            top_absentees.append({
                'student_id': sid,
                'full_name': f"{row['student__first_name']} {row['student__last_name']}",
                'level_display': level_map.get(row['student__level'], row['student__level']),
                'absence_count': absence_count,
                'total': total_s,
                'rate': round(absence_count / total_s * 100, 1) if total_s > 0 else 0,
            })

        return Response({
            'month': f"{year}-{str(month).zfill(2)}",
            'class_stats': class_stats,
            'top_absentees': top_absentees,
        })


class UnmarkedTodayView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrTeacher]

    def get(self, request):
        today = today_date.today()
        weekday = today.weekday()

        scheduled_class_ids = (
            Schedule.objects.filter(day_of_week=weekday)
            .values_list('class_ref_id', flat=True)
            .distinct()
        )

        marked_class_ids = (
            Attendance.objects.filter(date=today)
            .values_list('class_ref_id', flat=True)
            .distinct()
        )

        unmarked_ids = set(scheduled_class_ids) - set(marked_class_ids)

        qs = Class.objects.filter(id__in=unmarked_ids).select_related('teacher')
        if request.user.role == 'TEACHER':
            teacher = getattr(request.user, 'teacher_profile', None)
            qs = qs.filter(teacher=teacher) if teacher else qs.none()

        result = []
        for cls in qs:
            teacher_name = None
            if cls.teacher:
                teacher_name = f"{cls.teacher.first_name} {cls.teacher.last_name}"
            result.append({
                'class_id': cls.id,
                'class_name': cls.name,
                'class_color': cls.color,
                'level_display': cls.get_level_display(),
                'teacher_name': teacher_name,
            })

        return Response(result)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _create_expiry_notification(student, cls):
    """Notify the student and all admins that a SESSION plan just ran out."""
    from notifications.models import Notification
    from accounts.models import User

    full_name = f'{student.first_name} {student.last_name}'
    class_name = cls.name
    notifications = []
    if student.user:
        notifications.append(Notification(
            recipient=student.user,
            type=Notification.PLAN_EXPIRED,
            title='انتهى الاشتراك',
            message=f'انتهى اشتراكك في مادة {class_name}. يرجى التواصل مع الإدارة.',
        ))
    for admin in User.objects.filter(role='ADMIN'):
        notifications.append(Notification(
            recipient=admin,
            type=Notification.PLAN_EXPIRED,
            title='انتهى اشتراك تلميذ',
            message=f'انتهى اشتراك التلميذ {full_name} في مادة {class_name}.',
        ))
    Notification.objects.bulk_create(notifications)


def _notify_debt(student, cls, debt):
    """Notify the student + all admins that a SESSION plan has gone into debt.

    Uses update_or_create keyed on (recipient, type, title) so repeated overdraws
    for the same student+class update one notification's debt count instead of
    spamming a new row every time.
    """
    from notifications.models import Notification
    from accounts.models import User

    full_name = f'{student.first_name} {student.last_name}'
    class_name = cls.name

    student_title = f'تجاوز الاشتراك — {class_name}'
    if student.user:
        Notification.objects.update_or_create(
            recipient=student.user, type=Notification.PLAN_DEBT, title=student_title,
            defaults={
                'message': f'لقد تجاوزت اشتراكك في مادة {class_name}. عليك {debt} حصة/حصص إضافية. '
                           f'يرجى تسوية وضعيتك مع الإدارة.',
                'is_read': False,
            },
        )
    admin_title = f'تجاوز اشتراك تلميذ — {full_name} ({class_name})'
    for admin in User.objects.filter(role='ADMIN'):
        Notification.objects.update_or_create(
            recipient=admin, type=Notification.PLAN_DEBT, title=admin_title,
            defaults={
                'message': f'تجاوز التلميذ {full_name} اشتراكه في مادة {class_name}. الدين الحالي: {debt} حصة/حصص.',
                'is_read': False,
            },
        )


def adjust_sessions(student, cls, old_status, new_status):
    """Keep remaining_sessions in sync with attendance changes.

    - PRESENT -> ABSENT/LATE: refund one session (re-activates an EXPIRED plan if needed)
    - ABSENT/LATE/None -> PRESENT: consume one session; allows going negative (debt)
    Any other transition (including no change, or ABSENT <-> LATE) is a no-op.
    """
    if old_status == new_status:
        return

    from people.models import StudentPlan, StudentPlanStatus

    plan = StudentPlan.objects.filter(student=student, class_ref=cls).first()
    if not plan:
        return

    if old_status == Attendance.PRESENT and new_status in (Attendance.ABSENT, Attendance.LATE):
        cap = plan.total_sessions if plan.total_sessions is not None else plan.remaining_sessions + 1
        plan.remaining_sessions = min(cap, plan.remaining_sessions + 1)
        if plan.status == StudentPlanStatus.EXPIRED and plan.remaining_sessions > 0:
            plan.status = StudentPlanStatus.ACTIVE
        plan.save()

    elif old_status in (Attendance.ABSENT, Attendance.LATE, None) and new_status == Attendance.PRESENT:
        plan.remaining_sessions -= 1
        if plan.remaining_sessions == 0 and plan.status != StudentPlanStatus.EXPIRED:
            plan.status = StudentPlanStatus.EXPIRED
            plan.save()
            _create_expiry_notification(student, cls)
        else:
            plan.save()
        if plan.remaining_sessions < 0:
            _notify_debt(student, cls, -plan.remaining_sessions)
