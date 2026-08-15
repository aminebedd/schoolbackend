from django.core.management.base import BaseCommand
from people.models import Student, StudentPlan, StudentPlanStatus
from notifications.models import Notification
from accounts.models import User


class Command(BaseCommand):
    help = 'Expire StudentPlans where remaining_sessions <= 0 and notify students + admins.'

    def handle(self, *args, **kwargs):
        active_plans = (
            StudentPlan.objects
            .filter(status=StudentPlanStatus.ACTIVE, remaining_sessions__lte=0)
            .select_related('student__user', 'class_ref')
        )

        admin_users = list(User.objects.filter(role='ADMIN'))
        notifications_to_create = []
        expired_count = 0

        for sp in active_plans:
            sp.status = StudentPlanStatus.EXPIRED
            sp.save(update_fields=['status'])
            expired_count += 1

            student = sp.student
            full_name = f'{student.first_name} {student.last_name}'
            class_name = sp.class_ref.name if sp.class_ref else 'قسمك'

            if student.user:
                notifications_to_create.append(Notification(
                    recipient=student.user,
                    type=Notification.PLAN_EXPIRED,
                    title='انتهى الاشتراك',
                    message=f'انتهى اشتراكك في مادة {class_name}. لقد استخدمت جميع حصصك. يرجى التواصل مع الإدارة.',
                ))

            for admin in admin_users:
                notifications_to_create.append(Notification(
                    recipient=admin,
                    type=Notification.PLAN_EXPIRED,
                    title='انتهى اشتراك تلميذ',
                    message=f'انتهى اشتراك التلميذ {full_name} في مادة {class_name}.',
                ))

        if notifications_to_create:
            Notification.objects.bulk_create(notifications_to_create)

        updated_count = 0
        for student in Student.objects.all():
            has_active = student.plans.filter(status=StudentPlanStatus.ACTIVE).exists()
            if student.is_active != has_active:
                student.is_active = has_active
                student.save(update_fields=['is_active'])
                updated_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f'Done. {expired_count} plan(s) expired, '
                f'{len(notifications_to_create)} notification(s) created, '
                f'{updated_count} student status(es) updated.'
            )
        )
