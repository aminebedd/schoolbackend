"""
Migration 0009: Add subscription history support.

Changes:
- StudentPlan: add completed_at (DateTimeField, nullable)
- StudentPlan: add debt_deducted (IntegerField, default=0)
- StudentPlan: update status choices to include COMPLETED
- StudentPlan: remove unique_together (student, class_ref) constraint
  to allow multiple plan records per student per class (renewal history)
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('people', '0008_simplify_plan_model'),
    ]

    operations = [
        migrations.AddField(
            model_name='studentplan',
            name='completed_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='studentplan',
            name='debt_deducted',
            field=models.IntegerField(default=0),
        ),
        migrations.AlterField(
            model_name='studentplan',
            name='status',
            field=models.CharField(
                choices=[('ACTIVE', 'Active'), ('COMPLETED', 'Completed'), ('EXPIRED', 'Expired')],
                default='ACTIVE',
                max_length=10,
            ),
        ),
        migrations.AlterUniqueTogether(
            name='studentplan',
            unique_together=set(),
        ),
    ]
