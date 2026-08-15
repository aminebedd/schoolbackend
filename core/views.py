from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from .models import Speciality, AcademicLevel
from .serializers import SpecialitySerializer, AcademicLevelSerializer


class SpecialityListCreateView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        return Response(SpecialitySerializer(Speciality.objects.all(), many=True).data)

    def post(self, request):
        ser = SpecialitySerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response(SpecialitySerializer(ser.save()).data, status=status.HTTP_201_CREATED)


class SpecialityDetailView(APIView):
    permission_classes = [IsAdmin]

    def patch(self, request, pk):
        obj = get_object_or_404(Speciality, pk=pk)
        ser = SpecialitySerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        return Response(SpecialitySerializer(ser.save()).data)

    def delete(self, request, pk):
        get_object_or_404(Speciality, pk=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AcademicLevelListCreateView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        return Response(AcademicLevelSerializer(AcademicLevel.objects.all(), many=True).data)

    def post(self, request):
        ser = AcademicLevelSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response(AcademicLevelSerializer(ser.save()).data, status=status.HTTP_201_CREATED)


class AcademicLevelDetailView(APIView):
    permission_classes = [IsAdmin]

    def patch(self, request, pk):
        obj = get_object_or_404(AcademicLevel, pk=pk)
        ser = AcademicLevelSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        return Response(AcademicLevelSerializer(ser.save()).data)

    def delete(self, request, pk):
        get_object_or_404(AcademicLevel, pk=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
