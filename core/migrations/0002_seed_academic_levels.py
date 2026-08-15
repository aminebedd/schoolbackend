from django.db import migrations

# Historical labels from the old fixed SchoolLevel choices, kept here only
# so existing class levels keep a readable name after the field became free text.
LEVELS = [
    ('1AP', '1ère Année Primaire'),
    ('2AP', '2ème Année Primaire'),
    ('3AP', '3ème Année Primaire'),
    ('4AP', '4ème Année Primaire'),
    ('5AP', '5ème Année Primaire'),
    ('1AM', '1ère Année Moyenne'),
    ('2AM', '2ème Année Moyenne'),
    ('3AM', '3ème Année Moyenne'),
    ('4AM', '4ème Année Moyenne'),
    ('1AS', '1ère Année Secondaire'),
    ('2AS', '2ème Année Secondaire'),
    ('3AS', '3ème Année Secondaire (Terminale)'),
]


def seed_levels(apps, schema_editor):
    AcademicLevel = apps.get_model('core', 'AcademicLevel')
    Class = apps.get_model('classes', 'Class')

    for code, label in LEVELS:
        AcademicLevel.objects.get_or_create(name=label)

    code_to_label = dict(LEVELS)
    for cls in Class.objects.all():
        label = code_to_label.get(cls.level)
        if label and cls.level != label:
            cls.level = label
            cls.save(update_fields=['level'])


def noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0001_initial'),
        ('classes', '0003_alter_class_level'),
    ]

    operations = [
        migrations.RunPython(seed_levels, noop),
    ]
