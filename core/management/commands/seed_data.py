"""
Management command to seed the Algerian school reference data (Arabic labels).

Seeds only the models that already exist:
    core.AcademicLevel  ← الأطوار والمستويات
    core.Speciality     ← المواد

Usage:
    python manage.py seed_data
    python manage.py seed_data --dry-run
    python manage.py seed_data --levels-only
    python manage.py seed_data --subjects-only
"""
from django.core.management.base import BaseCommand
from django.db import transaction

from core.models import AcademicLevel, Speciality

# المستويات مرتّبة حسب التدرّج الدراسي
LEVELS = [
    # التعليم الابتدائي
    'السنة الأولى ابتدائي',
    'السنة الثانية ابتدائي',
    'السنة الثالثة ابتدائي',
    'السنة الرابعة ابتدائي',
    'السنة الخامسة ابتدائي',
    # التعليم المتوسط
    'السنة الأولى متوسط',
    'السنة الثانية متوسط',
    'السنة الثالثة متوسط',
    'السنة الرابعة متوسط',
    # التعليم الثانوي
    'السنة الأولى ثانوي',
    'السنة الثانية ثانوي',
    'السنة الثالثة ثانوي',
]

# اتحاد مواد الأطوار الثلاثة دون تكرار
SUBJECTS = [
    'اللغة العربية',
    'اللغة العربية وآدابها',
    'اللغة الفرنسية',
    'اللغة الإنجليزية',
    'الرياضيات',
    'التربية الإسلامية',
    'العلوم الإسلامية',
    'التربية المدنية',
    'التربية العلمية والتكنولوجية',
    'علوم الطبيعة والحياة',
    'العلوم الفيزيائية',
    'العلوم الفيزيائية والتكنولوجيا',
    'التكنولوجيا',
    'الإعلام الآلي',
    'التاريخ',
    'الجغرافيا',
    'التاريخ والجغرافيا',
    'التربية الفنية',
    'التربية التشكيلية',
    'التربية الموسيقية',
    'التربية البدنية والرياضية',
]


class Command(BaseCommand):
    help = 'Seed Algerian school levels and subjects with Arabic labels'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run', action='store_true', dest='dry_run',
            help='Show what would be created without writing to the database'
        )
        parser.add_argument(
            '--levels-only', action='store_true', dest='levels_only',
            help='Seed academic levels only'
        )
        parser.add_argument(
            '--subjects-only', action='store_true', dest='subjects_only',
            help='Seed subjects (specialities) only'
        )

    def handle(self, *args, **options):
        # Arabic labels crash the default cp1252 Windows console.
        stream = getattr(self.stdout, '_out', None)
        if hasattr(stream, 'reconfigure'):
            stream.reconfigure(encoding='utf-8', errors='replace')

        dry_run = options['dry_run']
        do_levels = not options['subjects_only']
        do_subjects = not options['levels_only']

        with transaction.atomic():
            if do_levels:
                self._seed(AcademicLevel, LEVELS, 'الأطوار والمستويات', dry_run)
            if do_subjects:
                self._seed(Speciality, SUBJECTS, 'المواد', dry_run)

            if dry_run:
                transaction.set_rollback(True)
                self.stdout.write(self.style.WARNING('\n⚠  dry-run — لم يتم حفظ أي شيء'))

    def _seed(self, model, names, label, dry_run):
        self.stdout.write(self.style.MIGRATE_HEADING(f'\n{label} ({model.__name__})'))
        existing = set(model.objects.filter(name__in=names).values_list('name', flat=True))
        created = 0

        for name in names:
            if name in existing:
                self.stdout.write(f'  ⚠  {name} — موجود مسبقًا')
                continue
            if not dry_run:
                model.objects.create(name=name)
            created += 1
            self.stdout.write(self.style.SUCCESS(f'  ✓  {name}'))

        verb = 'سيُضاف' if dry_run else 'أُضيف'
        self.stdout.write(
            f'  → {verb} {created} / {len(names)}  (تخطّي {len(names) - created})'
        )
