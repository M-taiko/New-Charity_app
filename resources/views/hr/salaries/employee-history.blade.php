@extends('layouts.modern')

@section('title', 'سجل المرتبات')

@section('content')
<div class="container-fluid">
    <div class="row mb-4" data-aos="fade-down">
        <div class="col-12">
            <div class="d-flex align-items-center justify-content-between flex-wrap gap-2">
                <div>
                    <h1 style="margin: 0; font-size: 2rem; font-weight: 700;">
                        <i class="fas fa-history"></i> سجل مرتبات {{ $employee->user?->name ?? 'الموظف' }}
                    </h1>
                    <p class="text-muted mb-0">{{ $employee->job_title }} — {{ $employee->department }}</p>
                </div>
                <a href="{{ route('hr.employees.index') }}" class="btn btn-outline-secondary">
                    <i class="fas fa-arrow-right"></i> رجوع
                </a>
            </div>
        </div>
    </div>

    <div class="card">
        <div class="card-header">
            <h5><i class="fas fa-list"></i> آخر 12 مرتباً</h5>
        </div>
        <div class="card-body p-0">
            <div class="table-responsive">
                <table class="table table-hover mb-0">
                    <thead>
                        <tr>
                            <th>الشهر</th>
                            <th>المرتب الأساسي</th>
                            <th>أيام الحضور</th>
                            <th>أيام الغياب</th>
                            <th>الخصومات</th>
                            <th>العلاوات</th>
                            <th>المرتب النهائي</th>
                            <th>الحالة</th>
                            <th>الإجراء</th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse($history as $salary)
                        <tr>
                            <td><strong>{{ $salary->month }}/{{ $salary->year }}</strong></td>
                            <td>{{ number_format($salary->base_salary, 2) }} ج.م</td>
                            <td>{{ $salary->attendance_days }}</td>
                            <td>{{ $salary->absence_days }}</td>
                            <td>{{ number_format($salary->deductions, 2) }} ج.م</td>
                            <td>{{ number_format($salary->bonuses, 2) }} ج.م</td>
                            <td><strong>{{ number_format($salary->final_salary, 2) }} ج.م</strong></td>
                            <td>
                                @switch($salary->status)
                                    @case('draft') <span class="badge bg-secondary">مسودة</span> @break
                                    @case('calculated') <span class="badge bg-info">محسوب</span> @break
                                    @case('approved') <span class="badge bg-warning">موافق عليه</span> @break
                                    @case('paid') <span class="badge bg-success">مدفوع</span> @break
                                @endswitch
                            </td>
                            <td>
                                <a href="{{ route('hr.salaries.show', $salary) }}" class="btn btn-sm btn-info" aria-label="عرض">
                                    <i class="fas fa-eye"></i>
                                </a>
                            </td>
                        </tr>
                        @empty
                        <tr><td colspan="9" class="text-center text-muted py-4">لا توجد مرتبات مسجلة لهذا الموظف</td></tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</div>
@endsection
