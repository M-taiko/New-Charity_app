<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\SalaryCalculation;
use App\Models\AttendanceRecord;
use App\Models\Expense;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

class SalaryCalculationService
{
    public function __construct(private TreasuryService $treasury) {}

    /**
     * Calculate salary for an employee in a specific month
     */
    public function calculateEmployeeSalary(Employee $employee, $year, $month, $calculationMethod = 'daily_rate')
    {
        return DB::transaction(function() use ($employee, $year, $month, $calculationMethod) {
            // Get or create salary calculation record
            $salary = SalaryCalculation::firstOrCreate(
                [
                    'employee_id' => $employee->id,
                    'year' => $year,
                    'month' => $month,
                ],
                [
                    'base_salary' => $employee->salary,
                    'total_working_days' => 30, // Default 30 days per month
                    'calculation_method' => $calculationMethod,
                    'calculated_by' => auth()->id(),
                    'calculated_at' => now(),
                    'status' => 'calculated',
                ]
            );

            // a recalculation of the month leaves what was already paid as it was paid
            if ($salary->status === 'paid') {
                return $salary;
            }

            // Count attendance records for the month
            $attendanceRecords = AttendanceRecord::where('employee_id', $employee->id)
                ->whereYear('date', $year)
                ->whereMonth('date', $month)
                ->get();

            $attendanceDays = $attendanceRecords->where('status', 'present')->count();
            $absenceDays = $attendanceRecords->where('status', 'absent')->count();
            $lateDays = $attendanceRecords->where('status', 'late')->count();
            $leaveDays = $attendanceRecords->where('status', 'leave')->count();

            // Update attendance data
            $salary->update([
                'attendance_days' => $attendanceDays,
                'absence_days' => $absenceDays,
                'late_days' => $lateDays,
                'leave_days' => $leaveDays,
            ]);

            // Calculate salary
            $salary->calculateSalary();
            $salary->save();

            return $salary;
        });
    }

    /**
     * Calculate salary for all active employees
     */
    public function calculateMonthSalaries($year, $month, $calculationMethod = 'daily_rate')
    {
        // Try both 'active' status and null status (if status field doesn't distinguish)
        $employees = Employee::where('status', 'active')
            ->orWhereNull('status')
            ->get();

        if ($employees->isEmpty()) {
            throw new \Exception('لا توجد موظفين نشطين لحساب المرتبات');
        }

        $calculations = [];

        foreach ($employees as $employee) {
            try {
                $calculation = $this->calculateEmployeeSalary($employee, $year, $month, $calculationMethod);
                if ($calculation) {
                    $calculations[] = $calculation;
                }
            } catch (\Exception $e) {
                // Log employee calculation error but continue with others
                \Log::warning("Failed to calculate salary for employee {$employee->id}: " . $e->getMessage());
            }
        }

        return $calculations;
    }

    /**
     * Add deduction or bonus to salary
     */
    public function addAllowance(SalaryCalculation $salary, $type, $name, $amount, $description = null)
    {
        $this->assertNotPaid($salary);

        $salary->allowances()->create([
            'type' => $type,
            'name' => $name,
            'amount' => $amount,
            'description' => $description,
        ]);

        // Recalculate salary
        $salary->update([
            'deductions' => $salary->deductions()->sum('amount'),
            'bonuses' => $salary->bonuses()->sum('amount'),
        ]);

        $salary->calculateSalary();
        $salary->save();

        return $salary;
    }

    /**
     * Pay an approved salary from a treasury: recorded as an expense paid straight
     * from it (balance check, ledger row and notices included), once.
     */
    public function recordSalaryAsExpense(SalaryCalculation $salary, int $treasuryId, int $userId): Expense
    {
        return DB::transaction(function () use ($salary, $treasuryId, $userId) {
            $salary = SalaryCalculation::with('employee.user')->where('id', $salary->id)->lockForUpdate()->firstOrFail();

            if ($salary->status !== 'approved') {
                throw new \Exception($salary->status === 'paid' ? 'تم صرف هذا المرتب بالفعل' : 'يجب الموافقة على المرتب أولاً');
            }
            if ((float) $salary->final_salary <= 0) {
                throw new \Exception('صافي المرتب يجب أن يكون أكبر من صفر');
            }

            $expense = $this->treasury->recordDirectExpenseFromTreasury(
                $treasuryId,
                $userId,
                $salary->final_salary,
                null,
                null,
                'راتب ' . ($salary->employee?->user?->name ?? 'موظف') . " - {$salary->month}/{$salary->year}",
                null
            );

            $salary->update(['status' => 'paid', 'paid_at' => now(), 'expense_id' => $expense->id]);

            return $expense;
        });
    }

    /**
     * Approve salary calculation
     */
    public function approveSalary(SalaryCalculation $salary)
    {
        $this->assertNotPaid($salary);
        $salary->approve(auth()->user());
    }

    /** the figures of a paid salary are closed — approving it again would let it be paid twice */
    private function assertNotPaid(SalaryCalculation $salary): void
    {
        if ($salary->status === 'paid') {
            throw new \Exception('لا يمكن تعديل راتب تم دفعه');
        }
    }

    /**
     * Get salary report for a month
     */
    public function getMonthlyReport($year, $month)
    {
        $salaries = SalaryCalculation::forMonth($year, $month)
            ->with(['employee', 'employee.user'])
            ->get();

        return [
            'year' => $year,
            'month' => $month,
            'total_salaries' => $salaries->sum('final_salary'),
            'count' => $salaries->count(),
            'salaries' => $salaries,
        ];
    }

    /**
     * Get salary history for an employee
     */
    public function getEmployeeSalaryHistory(Employee $employee, $limit = 12)
    {
        return SalaryCalculation::forEmployee($employee->id)
            ->orderByDesc('year')
            ->orderByDesc('month')
            ->limit($limit)
            ->get();
    }
}
