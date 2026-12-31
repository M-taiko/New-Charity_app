@extends('layouts.modern')

@section('content')
<div class="container-fluid">
    <div class="row mb-4" data-aos="fade-down">
        <div class="col-12">
            <h1 style="margin: 0; font-size: 2rem; font-weight: 700;">
                <i class="fas fa-user-tie"></i> {{ isset($socialCase) ? 'تعديل الحالة الاجتماعية' : 'إضافة حالة اجتماعية جديدة' }}
            </h1>
        </div>
    </div>

    <div class="row" data-aos="fade-up">
        <div class="col-lg-10 offset-lg-1">
            <div class="card">
                <div class="card-header" style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%); border: none;">
                    <h5 style="margin: 0; color: white;">
                        <i class="fas fa-form"></i> بيانات الحالة الاجتماعية - النموذج الكامل
                    </h5>
                </div>
                <div class="card-body">
                    <form action="{{ isset($socialCase) ? route('social_cases.update', $socialCase) : route('social_cases.store') }}" method="POST" enctype="multipart/form-data">
                        @csrf
                        @if(isset($socialCase))
                            @method('PUT')
                        @endif

                        <!-- SECTION 1: Basic Information -->
                        <div class="mb-4">
                            <h6 style="color: #4facfe; font-weight: 700; border-bottom: 2px solid #4facfe; padding-bottom: 10px; margin-bottom: 20px;">
                                <i class="fas fa-user-circle"></i> البيانات الأساسية
                            </h6>

                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>اسم الحالة <span class="text-danger">*</span></strong></label>
                                    <input type="text" name="name" class="form-control @error('name') is-invalid @enderror"
                                           value="{{ old('name', $socialCase->name ?? '') }}" required placeholder="اسم الشخص المحتاج">
                                    @error('name')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>رقم الهاتف <span class="text-danger">*</span></strong></label>
                                    <input type="tel" name="phone" class="form-control @error('phone') is-invalid @enderror"
                                           value="{{ old('phone', $socialCase->phone ?? '') }}" required placeholder="رقم هاتفه/ها">
                                    @error('phone')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>

                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>تابعة لمن <span class="text-danger">*</span></strong></label>
                                    <input type="text" name="affiliated_to" class="form-control @error('affiliated_to') is-invalid @enderror"
                                           value="{{ old('affiliated_to', $socialCase->affiliated_to ?? '') }}" required placeholder="جمعية / جهة / مدرسة...">
                                    @error('affiliated_to')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>حالة الحالة <span class="text-danger">*</span></strong></label>
                                    <select name="case_intake_status" class="form-select @error('case_intake_status') is-invalid @enderror" required>
                                        <option value="">-- اختر --</option>
                                        <option value="searched_by_phone" {{ old('case_intake_status', $socialCase->case_intake_status ?? '') == 'searched_by_phone' ? 'selected' : '' }}>تم البحث بالهاتف</option>
                                        <option value="completed_externally" {{ old('case_intake_status', $socialCase->case_intake_status ?? '') == 'completed_externally' ? 'selected' : '' }}>تم التنفيذ من الخارج</option>
                                        <option value="needs_research" {{ old('case_intake_status', $socialCase->case_intake_status ?? '') == 'needs_research' ? 'selected' : '' }}>تحتاج لبحث</option>
                                    </select>
                                    @error('case_intake_status')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>
                        </div>

                        <!-- SECTION 2: Personal Information -->
                        <div class="mb-4">
                            <h6 style="color: #4facfe; font-weight: 700; border-bottom: 2px solid #4facfe; padding-bottom: 10px; margin-bottom: 20px;">
                                <i class="fas fa-id-card"></i> البيانات الشخصية
                            </h6>

                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>الجنسية <span class="text-danger">*</span></strong></label>
                                    <div class="btn-group w-100" role="group">
                                        <input type="radio" name="nationality" id="nationality_egyptian" value="egyptian"
                                               class="btn-check" {{ old('nationality', $socialCase->nationality ?? '') == 'egyptian' ? 'checked' : '' }}
                                               onchange="toggleNationalityField()">
                                        <label class="btn btn-outline-primary" for="nationality_egyptian">
                                            <i class="fas fa-flag"></i> مصري
                                        </label>

                                        <input type="radio" name="nationality" id="nationality_other" value="other"
                                               class="btn-check" {{ old('nationality', $socialCase->nationality ?? '') == 'other' ? 'checked' : '' }}
                                               onchange="toggleNationalityField()">
                                        <label class="btn btn-outline-primary" for="nationality_other">
                                            <i class="fas fa-globe"></i> أخرى
                                        </label>
                                    </div>
                                    @error('nationality')
                                        <div class="invalid-feedback d-block">{{ $message }}</div>
                                    @enderror
                                </div>
                                <div class="col-md-6 mb-3" id="national_id_field">
                                    <label class="form-label"><strong>رقم الهوية الوطنية <span class="text-danger" id="id_required">*</span></strong></label>
                                    <input type="text" id="national_id_input" name="national_id" class="form-control @error('national_id') is-invalid @enderror"
                                           value="{{ old('national_id', $socialCase->national_id ?? '') }}"
                                           placeholder="14 رقم للمصريين" maxlength="14" pattern="\d{14}">
                                    <small class="text-muted d-block mt-1" id="national_id_hint">أدخل 14 رقم فقط للمصريين</small>
                                    @error('national_id')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>
                        </div>

                        <!-- SECTION 3: Housing Information -->
                        <div class="mb-4">
                            <h6 style="color: #4facfe; font-weight: 700; border-bottom: 2px solid #4facfe; padding-bottom: 10px; margin-bottom: 20px;">
                                <i class="fas fa-map-marker-alt"></i> معلومات السكن
                            </h6>

                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    @php
                                        $currentCity = old('city', $socialCase->city ?? '');
                                        $cityIsStandard = in_array($currentCity, \App\Support\EgyptianGovernorates::LIST, true);
                                    @endphp
                                    <label class="form-label"><strong>المحافظة</strong></label>
                                    <select name="city" class="form-select @error('city') is-invalid @enderror">
                                        <option value="">-- اختر المحافظة --</option>
                                        @foreach(\App\Support\EgyptianGovernorates::LIST as $governorate)
                                            <option value="{{ $governorate }}" {{ $currentCity === $governorate ? 'selected' : '' }}>{{ $governorate }}</option>
                                        @endforeach
                                        {{-- قيمة قديمة غير موجودة في القائمة تبقى ظاهرة كخيار حتى لا تمسح عند التعديل --}}
                                        @if($currentCity !== '' && $currentCity !== null && !$cityIsStandard)
                                            <option value="{{ $currentCity }}" selected>{{ $currentCity }}</option>
                                        @endif
                                    </select>
                                    @error('city')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>

                            <div class="row">
                                <div class="col-md-12 mb-3">
                                    <label class="form-label"><strong>العنوان <span class="text-danger">*</span></strong></label>
                                    <textarea name="address" class="form-control @error('address') is-invalid @enderror" rows="2" placeholder="العنوان الكامل">{{ old('address', $socialCase->address ?? '') }}</textarea>
                                    @error('address')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>

                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>نوع السكن <span class="text-danger">*</span></strong></label>
                                    <select name="house_type" class="form-select @error('house_type') is-invalid @enderror">
                                        <option value="">-- اختر --</option>
                                        <option value="owned" {{ old('house_type', $socialCase->house_type ?? '') == 'owned' ? 'selected' : '' }}>ملك خاص</option>
                                        <option value="rented" {{ old('house_type', $socialCase->house_type ?? '') == 'rented' ? 'selected' : '' }}>إيجار</option>
                                        <option value="borrowed" {{ old('house_type', $socialCase->house_type ?? '') == 'borrowed' ? 'selected' : '' }}>معار</option>
                                        <option value="shelter" {{ old('house_type', $socialCase->house_type ?? '') == 'shelter' ? 'selected' : '' }}>ملجأ</option>
                                    </select>
                                    @error('house_type')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>حالة السكن <span class="text-danger">*</span></strong></label>
                                    <select name="house_condition" class="form-select @error('house_condition') is-invalid @enderror">
                                        <option value="">-- اختر --</option>
                                        <option value="excellent" {{ old('house_condition', $socialCase->house_condition ?? '') == 'excellent' ? 'selected' : '' }}>ممتازة</option>
                                        <option value="good" {{ old('house_condition', $socialCase->house_condition ?? '') == 'good' ? 'selected' : '' }}>جيدة</option>
                                        <option value="fair" {{ old('house_condition', $socialCase->house_condition ?? '') == 'fair' ? 'selected' : '' }}>متوسطة</option>
                                        <option value="poor" {{ old('house_condition', $socialCase->house_condition ?? '') == 'poor' ? 'selected' : '' }}>سيئة</option>
                                    </select>
                                    @error('house_condition')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>
                        </div>

                        <!-- SECTION 4: Financial Information -->
                        <div class="mb-4">
                            <h6 style="color: #4facfe; font-weight: 700; border-bottom: 2px solid #4facfe; padding-bottom: 10px; margin-bottom: 20px;">
                                <i class="fas fa-money-bill-wave"></i> المعلومات المالية
                            </h6>

                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>الدخل الشهري (ج.م) <span class="text-danger">*</span></strong></label>
                                    <input type="number" name="monthly_income" class="form-control @error('monthly_income') is-invalid @enderror"
                                           value="{{ old('monthly_income', $socialCase->monthly_income ?? '') }}" step="0.01" min="0" placeholder="0.00">
                                    @error('monthly_income')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>مصدر الدخل <span class="text-danger">*</span></strong></label>
                                    <input type="text" name="income_source" class="form-control @error('income_source') is-invalid @enderror"
                                           value="{{ old('income_source', $socialCase->income_source ?? '') }}" placeholder="عمل / معاش / إعانة...">
                                    @error('income_source')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>

                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>المصروفات الشهرية (ج.م) <span class="text-danger">*</span></strong></label>
                                    <input type="number" name="monthly_expenses" class="form-control @error('monthly_expenses') is-invalid @enderror"
                                           value="{{ old('monthly_expenses', $socialCase->monthly_expenses ?? '') }}" step="0.01" min="0" placeholder="0.00" onchange="checkExpenseWarning()">
                                    @error('monthly_expenses')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>
                        </div>

                        <!-- SECTION 5: Family Information -->
                        <div class="mb-4">
                            <h6 style="color: #4facfe; font-weight: 700; border-bottom: 2px solid #4facfe; padding-bottom: 10px; margin-bottom: 20px;">
                                <i class="fas fa-users"></i> معلومات الأسرة
                            </h6>

                            <div class="row">
                                <div class="col-md-4 mb-3">
                                    <label class="form-label"><strong>تكوين الأسرة <span class="text-danger">*</span></strong></label>
                                    <input type="text" name="family_composition" class="form-control @error('family_composition') is-invalid @enderror"
                                           value="{{ old('family_composition', $socialCase->family_composition ?? '') }}" placeholder="مثال: أم + 3 أطفال">
                                    @error('family_composition')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                                <div class="col-md-4 mb-3">
                                    <label class="form-label"><strong>عدد الأطفال <span class="text-danger">*</span></strong></label>
                                    <input type="number" name="children_count" class="form-control @error('children_count') is-invalid @enderror"
                                           value="{{ old('children_count', $socialCase->children_count ?? '') }}" min="0" placeholder="0">
                                    @error('children_count')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                                <div class="col-md-4 mb-3">
                                    <label class="form-label"><strong>عدد الأشخاص ذوي الإعاقة <span class="text-danger">*</span></strong></label>
                                    <input type="number" name="disabled_count" class="form-control @error('disabled_count') is-invalid @enderror"
                                           value="{{ old('disabled_count', $socialCase->disabled_count ?? '') }}" min="0" placeholder="0" onchange="toggleDisabilityField()">
                                    @error('disabled_count')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>

                            <div class="row" id="disability_type_field" style="display: none;">
                                <div class="col-md-12 mb-3">
                                    <label class="form-label"><strong>نوع الإعاقة</strong></label>
                                    <input type="text" name="disability_type" class="form-control @error('disability_type') is-invalid @enderror"
                                           value="{{ old('disability_type', $socialCase->disability_type ?? '') }}" placeholder="حركية / بصرية / سمعية / ذهنية / أخرى">
                                    @error('disability_type')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>

                            <!-- Family Members Section -->
                            <div class="row mt-4">
                                <div class="col-md-12 mb-3">
                                    <label class="form-label"><strong>عدد أفراد الأسرة (تفصيلي) <span class="text-danger">*</span></strong></label>
                                    <input type="number" id="familyMembersCount" name="family_members_count" class="form-control @error('family_members_count') is-invalid @enderror"
                                           value="{{ old('family_members_count', isset($socialCase) ? ($socialCase->family_members_count ?? $socialCase->familyMembers->count()) : 1) }}"
                                           min="0" max="20" placeholder="عدد أفراد الأسرة" onchange="generateFamilyMembersInputs()">
                                    @error('family_members_count')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>

                            <!-- Family Members Container -->
                            <div id="familyMembersContainer" class="row mt-3"></div>
                        </div>

                        <!-- SECTION 6: Health Information -->
                        <div class="mb-4">
                            <h6 style="color: #4facfe; font-weight: 700; border-bottom: 2px solid #4facfe; padding-bottom: 10px; margin-bottom: 20px;">
                                <i class="fas fa-heartbeat"></i> المعلومات الصحية
                            </h6>

                            <div class="row">
                                <div class="col-md-12 mb-3">
                                    <label class="form-label"><strong>الحالة الصحية</strong></label>
                                    <textarea name="health_conditions" class="form-control @error('health_conditions') is-invalid @enderror" rows="2" placeholder="أمراض مزمنة، حالات صحية خاصة...">{{ old('health_conditions', $socialCase->health_conditions ?? '') }}</textarea>
                                    @error('health_conditions')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>
                        </div>

                        <!-- SECTION 7: Assistance Information -->
                        <div class="mb-4">
                            <h6 style="color: #4facfe; font-weight: 700; border-bottom: 2px solid #4facfe; padding-bottom: 10px; margin-bottom: 20px;">
                                <i class="fas fa-hand-holding-heart"></i> نوع المساعدة المطلوبة
                            </h6>

                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>نوع المساعدة <span class="text-danger">*</span></strong></label>
                                    <select name="assistance_type" class="form-select @error('assistance_type') is-invalid @enderror" onchange="toggleOtherAssistance()" required>
                                        <option value="">-- اختر --</option>
                                        <option value="financial" {{ old('assistance_type', $socialCase->assistance_type ?? '') == 'financial' ? 'selected' : '' }}>مساعدة مالية</option>
                                        <option value="medical" {{ old('assistance_type', $socialCase->assistance_type ?? '') == 'medical' ? 'selected' : '' }}>مساعدة طبية</option>
                                        <option value="food" {{ old('assistance_type', $socialCase->assistance_type ?? '') == 'food' ? 'selected' : '' }}>مساعدة غذائية</option>
                                        <option value="education" {{ old('assistance_type', $socialCase->assistance_type ?? '') == 'education' ? 'selected' : '' }}>مساعدة تعليمية</option>
                                        <option value="housing" {{ old('assistance_type', $socialCase->assistance_type ?? '') == 'housing' ? 'selected' : '' }}>مساعدة سكنية</option>
                                        <option value="other" {{ old('assistance_type', $socialCase->assistance_type ?? '') == 'other' ? 'selected' : '' }}>أخرى</option>
                                        {{-- a type no longer offered stays on the case that has it --}}
                                        @php $olderTypes = ['cash' => 'مبلغ نقدي', 'monthly_salary' => 'مبلغ شهري', 'medicine' => 'أدوية', 'treatment' => 'علاج']; @endphp
                                        @if(isset($socialCase) && isset($olderTypes[$socialCase->assistance_type]))
                                        <option value="{{ $socialCase->assistance_type }}" {{ old('assistance_type', $socialCase->assistance_type) == $socialCase->assistance_type ? 'selected' : '' }}>{{ $olderTypes[$socialCase->assistance_type] }}</option>
                                        @endif
                                    </select>
                                    @error('assistance_type')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                                <div class="col-md-6 mb-3" id="other_assistance_field" style="display: none;">
                                    <label class="form-label"><strong>نوع المساعدة الأخرى</strong></label>
                                    <input type="text" name="other_assistance" class="form-control @error('other_assistance') is-invalid @enderror"
                                           value="{{ old('other_assistance', $socialCase->other_assistance ?? '') }}" placeholder="حدد نوع المساعدة">
                                    @error('other_assistance')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>

                            <div class="row">
                                <div class="col-md-12 mb-3">
                                    <label class="form-label"><strong>سبب المساعدة</strong></label>
                                    <textarea name="assistance_reason" class="form-control @error('assistance_reason') is-invalid @enderror" rows="2" placeholder="شرح تفصيلي لسبب المساعدة">{{ old('assistance_reason', $socialCase->assistance_reason ?? '') }}</textarea>
                                    @error('assistance_reason')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>
                        </div>

                        <!-- SECTION 8: General Notes -->
                        <div class="mb-4">
                            <h6 style="color: #4facfe; font-weight: 700; border-bottom: 2px solid #4facfe; padding-bottom: 10px; margin-bottom: 20px;">
                                <i class="fas fa-file-alt"></i> ملاحظات عامة
                            </h6>

                            <div class="row">
                                <div class="col-md-12 mb-3">
                                    <label class="form-label"><strong>الوصف والملاحظات</strong></label>
                                    <textarea name="description" class="form-control @error('description') is-invalid @enderror" rows="3" placeholder="ملاحظات إضافية عن الحالة">{{ old('description', $socialCase->description ?? '') }}</textarea>
                                    @error('description')
                                        <div class="invalid-feedback">{{ $message }}</div>
                                    @enderror
                                </div>
                            </div>
                        </div>

                        <!-- SECTION 9: Documents (if editing) -->
                        @if(isset($socialCase))
                        <div class="mb-4">
                            <h6 style="color: #4facfe; font-weight: 700; border-bottom: 2px solid #4facfe; padding-bottom: 10px; margin-bottom: 20px;">
                                <i class="fas fa-file-upload"></i> المستندات والصور
                            </h6>

                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>اختر نوع المستند</strong></label>
                                    <select id="document_type_select" class="form-select">
                                        <option value="">-- اختر --</option>
                                        <option value="national_id">هوية شخصية</option>
                                        <option value="passport">جواز سفر</option>
                                        <option value="family_book">دفتر عائلة</option>
                                        <option value="birth_certificate">شهادة ميلاد</option>
                                        <option value="marriage_certificate">شهادة زواج</option>
                                        <option value="divorce_certificate">شهادة طلاق</option>
                                        <option value="school_certificate">شهادة مدرسية</option>
                                        <option value="medical_report">تقرير طبي</option>
                                        <option value="disability_certificate">شهادة إعاقة</option>
                                        <option value="personal_photo">صورة شخصية</option>
                                        <option value="family_photo">صورة عائلية</option>
                                        <option value="house_exterior">صورة البيت من الخارج</option>
                                        <option value="house_interior">صورة البيت من الداخل</option>
                                        <option value="work_certificate">شهادة عمل</option>
                                        <option value="income_certificate">شهادة دخل</option>
                                        <option value="utility_bill">فاتورة كهرباء/ماء</option>
                                        <option value="other">أخرى</option>
                                    </select>
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label"><strong>رفع الملف</strong></label>
                                    <input type="file" id="document_file_input" class="form-control" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx">
                                </div>
                            </div>

                            <button type="button" class="btn btn-info btn-sm mb-3" onclick="addDocument()">
                                <i class="fas fa-plus"></i> إضافة مستند
                            </button>

                            <input type="hidden" name="documents" id="documents_input" value="[]">

                            <div id="documents_list" class="list-group"></div>
                        </div>
                        @endif

                        <!-- Submit Buttons -->
                        <div class="d-flex gap-2 mt-4">
                            <button type="submit" class="btn btn-success" style="background: linear-gradient(135deg, #4caf50 0%, #8bc34a 100%); border: none;">
                                <i class="fas fa-save"></i> {{ isset($socialCase) ? 'تحديث البيانات' : 'إضافة الحالة' }}
                            </button>
                            <a href="{{ isset($socialCase) ? route('social_cases.index') : route('social_cases.index') }}" class="btn btn-secondary">
                                <i class="fas fa-times"></i> إلغاء
                            </a>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    </div>
</div>

@php
    // saving replaces the case's members with the ones the form sends, so it must start from the saved ones
    $familyMembers = array_values(old('family_members', isset($socialCase)
        ? $socialCase->familyMembers->map->only(['name', 'relationship', 'gender', 'status', 'phone'])->all()
        : []));
@endphp

<script>
    const savedFamilyMembers = @json($familyMembers);
    const familyMemberFields = ['name', 'relationship', 'gender', 'status', 'phone'];

    // the ID is required, and 14 digits long, for Egyptians only
    function toggleNationalityField() {
        const egyptian = document.getElementById('nationality_egyptian').checked;
        const input = document.getElementById('national_id_input');

        input.required = egyptian;
        if (egyptian) {
            input.pattern = '\\d{14}';
        } else {
            input.removeAttribute('pattern');
        }
        document.getElementById('id_required').textContent = egyptian ? '*' : '';
        document.getElementById('national_id_hint').textContent = egyptian ? 'أدخل 14 رقم فقط للمصريين' : '';
    }

    function toggleDisabilityField() {
        const disabledCount = parseInt(document.querySelector('input[name="disabled_count"]').value) || 0;
        const field = document.getElementById('disability_type_field');
        field.style.display = disabledCount > 0 ? 'flex' : 'none';
    }

    function toggleOtherAssistance() {
        const assistanceType = document.querySelector('select[name="assistance_type"]').value;
        const field = document.getElementById('other_assistance_field');
        field.style.display = assistanceType === 'other' ? 'block' : 'none';
    }

    function checkExpenseWarning() {
        const monthlyIncome = parseFloat(document.querySelector('input[name="monthly_income"]').value) || 0;
        const monthlyExpenses = parseFloat(document.querySelector('input[name="monthly_expenses"]').value) || 0;

        if (monthlyExpenses > monthlyIncome) {
            console.warn('تنبيه: المصروفات أكثر من الدخل');
        }
    }

    function addDocument() {
        const typeSelect = document.getElementById('document_type_select');
        const fileInput = document.getElementById('document_file_input');
        const documentType = typeSelect.value;

        if (!documentType || !fileInput.files.length) {
            alert('يرجى اختيار نوع المستند والملف');
            return;
        }

        const file = fileInput.files[0];
        const reader = new FileReader();

        reader.onload = function(e) {
            const documents = JSON.parse(document.getElementById('documents_input').value);
            documents.push({
                name: file.name,
                type: documentType,
                file: e.target.result
            });

            document.getElementById('documents_input').value = JSON.stringify(documents);
            renderDocuments();

            typeSelect.value = '';
            fileInput.value = '';
        };

        reader.readAsDataURL(file);
    }

    function renderDocuments() {
        const documents = JSON.parse(document.getElementById('documents_input').value);
        const list = document.getElementById('documents_list');
        list.innerHTML = '';

        documents.forEach((doc, index) => {
            const item = document.createElement('div');
            item.className = 'list-group-item d-flex align-items-center justify-content-between';
            item.innerHTML = `
                <div>
                    <strong>${doc.name}</strong>
                    <small class="text-muted d-block">${doc.type}</small>
                </div>
                <button type="button" class="btn btn-danger btn-sm" onclick="removeDocument(${index})">
                    <i class="fas fa-trash"></i> حذف
                </button>
            `;
            list.appendChild(item);
        });
    }

    function removeDocument(index) {
        let documents = JSON.parse(document.getElementById('documents_input').value);
        documents.splice(index, 1);
        document.getElementById('documents_input').value = JSON.stringify(documents);
        renderDocuments();
    }

    function familyMemberField(index, field) {
        return document.querySelector(`[name="family_members[${index}][${field}]"]`);
    }

    // what is typed in the rows now, so that changing the count loses nothing
    function readFamilyMembers() {
        return Array.from(document.getElementById('familyMembersContainer').children, (row, i) =>
            Object.fromEntries(familyMemberFields.map(field => [field, familyMemberField(i, field).value])));
    }

    function fillFamilyMember(index, member) {
        familyMemberFields.forEach(field => {
            const value = member[field];
            if (value === null || value === undefined) {
                return;
            }
            const input = familyMemberField(index, field);
            // a relationship written in words elsewhere is kept, not dropped
            if (input.tagName === 'SELECT' && !Array.from(input.options).some(option => option.value === value)) {
                input.add(new Option(value, value));
            }
            input.value = value;
        });
    }

    function generateFamilyMembersInputs(members = readFamilyMembers()) {
        const familyMembersCount = document.getElementById('familyMembersCount');
        const familyMembersContainer = document.getElementById('familyMembersContainer');

        if (!familyMembersCount || !familyMembersContainer) {
            return;
        }

        const count = parseInt(familyMembersCount.value) || 0;
        familyMembersContainer.innerHTML = '';

        for (let i = 0; i < count; i++) {
            const memberDiv = document.createElement('div');
            memberDiv.className = 'col-md-12 mb-3';
            memberDiv.innerHTML = `
                <div class="card" style="border-left: 4px solid ${i === 0 ? '#4facfe' : '#e0e0e0'}; border-radius: 8px;">
                    <div class="card-body">
                        <h6 class="card-title mb-3" style="color: ${i === 0 ? '#4facfe' : '#666'};">
                            <i class="fas fa-${i === 0 ? 'home' : 'user'}"></i> ${i === 0 ? 'رب الأسرة (الفرد الأول)' : `الفرد #${i}`}
                        </h6>
                        <div class="row g-3">
                            <div class="col-md-6">
                                <label class="form-label"><strong>الاسم</strong></label>
                                <input type="text" name="family_members[${i}][name]" class="form-control" placeholder="أدخل الاسم">
                            </div>
                            <div class="col-md-6">
                                <label class="form-label"><strong>صلة القرابة</strong></label>
                                <select name="family_members[${i}][relationship]" class="form-select">
                                    <option value="">-- اختر --</option>
                                    <option value="father" ${i === 0 ? 'selected' : ''}>أب / رب أسرة</option>
                                    <option value="mother">أم</option>
                                    <option value="son">ابن</option>
                                    <option value="daughter">ابنة</option>
                                    <option value="brother">أخ</option>
                                    <option value="sister">أخت</option>
                                    <option value="wife">زوجة</option>
                                    <option value="husband">زوج</option>
                                    <option value="grandfather">جد</option>
                                    <option value="grandmother">جدة</option>
                                    <option value="other">أخرى</option>
                                </select>
                            </div>
                            <div class="col-md-4">
                                <label class="form-label"><strong>النوع</strong></label>
                                <select name="family_members[${i}][gender]" class="form-select">
                                    <option value="">-- اختر --</option>
                                    <option value="male">ذكر</option>
                                    <option value="female">أنثى</option>
                                </select>
                            </div>
                            <div class="col-md-4">
                                <label class="form-label"><strong>الحالة الصحية</strong></label>
                                <select name="family_members[${i}][status]" class="form-select">
                                    <option value="healthy" selected>سليم</option>
                                    <option value="sick">مريض</option>
                                    <option value="disabled">معاق</option>
                                    <option value="deceased">متوفى</option>
                                    <option value="unknown">غير معروف</option>
                                </select>
                            </div>
                            <div class="col-md-4">
                                <label class="form-label"><strong>رقم الهاتف (اختياري)</strong></label>
                                <input type="tel" name="family_members[${i}][phone]" class="form-control" placeholder="رقم الهاتف">
                            </div>
                        </div>
                    </div>
                </div>
            `;
            familyMembersContainer.appendChild(memberDiv);
            if (members[i]) {
                fillFamilyMember(i, members[i]);
            }
        }
    }

    document.addEventListener('DOMContentLoaded', function() {
        toggleNationalityField();
        toggleDisabilityField();
        toggleOtherAssistance();
        if (document.getElementById('documents_input')) {
            renderDocuments();
        }

        const count = document.getElementById('familyMembersCount');
        count.value = Math.max(parseInt(count.value) || 0, savedFamilyMembers.length);
        generateFamilyMembersInputs(savedFamilyMembers);

        // a row without a name is not a member yet: it is not sent
        count.form.addEventListener('submit', function() {
            readFamilyMembers().forEach((member, i) => {
                familyMemberFields.forEach(field => {
                    familyMemberField(i, field).disabled = member.name.trim() === '';
                });
            });
        });
    });
</script>

@endsection
