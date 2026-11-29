@extends('layouts.modern')

@section('content')
<div class="container-fluid">
    <div class="row mb-4" data-aos="fade-down">
        <div class="col-12">
            <div style="display: flex; align-items: center; justify-content: space-between;">
                <div>
                    <h1 style="margin: 0; font-size: 2rem; font-weight: 700;">
                        <i class="fas fa-edit"></i> تعديل المصروف #{{ $expense->id }}
                    </h1>
                    <p style="margin: 0.5rem 0 0 0; color: #6b7280; font-size: 0.95rem;">
                        تعديل مباشر بواسطة {{ auth()->user()->hasRole('مدير') ? 'المدير' : 'المحاسب' }}
                    </p>
                </div>
                <a href="{{ route('expenses.show', $expense) }}" class="btn btn-secondary">
                    <i class="fas fa-arrow-right"></i> رجوع
                </a>
            </div>
        </div>
    </div>

    @if(session('error'))
        <div class="alert alert-danger alert-dismissible fade show" role="alert">
            <i class="fas fa-exclamation-circle"></i> {{ session('error') }}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        </div>
    @endif

    <div class="row" data-aos="fade-up">
        <div class="col-lg-8">
            <div class="card">
                <div class="card-header" style="background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%); border: none;">
                    <h5 style="margin: 0; color: white;">
                        <i class="fas fa-pencil-alt"></i> بيانات المصروف
                    </h5>
                </div>
                <div class="card-body">
                    <form action="{{ route('expenses.update', $expense) }}" method="POST" enctype="multipart/form-data" id="expenseForm">
                        @csrf
                        @method('PUT')

                        <!-- 4-Level Cascading Category / Item -->
                        <div class="mb-3">
                            <label class="form-label fw-bold"><i class="fas fa-sitemap"></i> التوجيه المحاسبي</label>
                            <small class="text-muted d-block mb-2">التوجيه إلزامي حتى آخر مستوى متاح من الفئات والبنود</small>
                            <div class="row g-2">
                                <div class="col-md-6">
                                    <select id="cat_level1" class="form-select" onchange="catLoadChildren(1, this.value)">
                                        <option value="">م1: اختر النوع الرئيسي</option>
                                        @foreach($categoryRoots as $root)
                                            <option value="{{ $root->id }}">{{ $root->name }}</option>
                                        @endforeach
                                    </select>
                                    <div class="text-danger small mt-1" id="dirErr1" style="display:none;"></div>
                                </div>
                                <div class="col-md-6">
                                    <select id="cat_level2" class="form-select" onchange="catLoadChildren(2, this.value)" disabled>
                                        <option value="">م2: اختر القائمة الفرعية</option>
                                    </select>
                                    <div class="text-danger small mt-1" id="dirErr2" style="display:none;"></div>
                                </div>
                                <div class="col-md-6">
                                    <select id="cat_level3" class="form-select" onchange="catSetLevel3(this.value)" disabled>
                                        <option value="">م3: اختر البيان</option>
                                    </select>
                                    <div class="text-danger small mt-1" id="dirErr3" style="display:none;"></div>
                                </div>
                                <div class="col-md-6">
                                    <select id="cat_item" name="expense_item_id" class="form-select" onchange="setDefaultAmount()" disabled>
                                        <option value="">م4: اختر التوجيه النهائي</option>
                                    </select>
                                    @error('expense_item_id')
                                        <div class="text-danger small mt-1">{{ $message }}</div>
                                    @enderror
                                    <div class="text-danger small mt-1" id="dirErrItem" style="display:none;"></div>
                                </div>
                            </div>
                            <input type="hidden" name="expense_category_id" id="final_category_id">
                            <small class="text-muted d-block mt-1" id="default-amount-info"></small>
                            @error('expense_category_id')
                                <div class="text-danger small">{{ $message }}</div>
                            @enderror
                        </div>

                        <!-- Expense Type -->
                        <div class="mb-3">
                            <label class="form-label"><strong><i class="fas fa-tag"></i> نوع المصروف</strong></label>
                            <div class="btn-group w-100" role="group">
                                <input type="radio" name="expense_type" id="type_social_case" value="social_case" class="btn-check"
                                    {{ old('expense_type', $expense->type) == 'social_case' ? 'checked' : '' }}
                                    onchange="toggleExpenseType()">
                                <label class="btn btn-outline-primary" for="type_social_case">
                                    <i class="fas fa-users"></i> حالة اجتماعية
                                </label>

                                <input type="radio" name="expense_type" id="type_general" value="general" class="btn-check"
                                    {{ old('expense_type', $expense->type) == 'general' ? 'checked' : '' }}
                                    onchange="toggleExpenseType()">
                                <label class="btn btn-outline-primary" for="type_general">
                                    <i class="fas fa-receipt"></i> مصروفات أخرى
                                </label>
                            </div>
                        </div>

                        <div class="row mb-3">
                            <!-- Social Case -->
                            <div class="col-md-6" id="social-case-field" style="{{ old('expense_type', $expense->type) == 'social_case' ? '' : 'display:none;' }}">
                                <label class="form-label"><strong>الحالة الاجتماعية</strong></label>
                                <select name="social_case_id" id="social_case_select" class="form-select @error('social_case_id') is-invalid @enderror">
                                    <option value="">-- اختر حالة --</option>
                                    @foreach($cases as $case)
                                        <option value="{{ $case->id }}"
                                            {{ old('social_case_id', $expense->social_case_id) == $case->id ? 'selected' : '' }}>
                                            {{ $case->name }}
                                        </option>
                                    @endforeach
                                </select>
                                @error('social_case_id')
                                    <div class="invalid-feedback">{{ $message }}</div>
                                @enderror
                            </div>

                            <div class="col-md-6">
                                <label class="form-label"><strong>تاريخ المصروف</strong></label>
                                <input type="date" name="expense_date" class="form-control @error('expense_date') is-invalid @enderror"
                                    value="{{ old('expense_date', $expense->expense_date?->format('Y-m-d')) }}" required>
                                @error('expense_date')
                                    <div class="invalid-feedback">{{ $message }}</div>
                                @enderror
                            </div>
                        </div>

                        <!-- Amount -->
                        <div class="mb-3">
                            <label class="form-label"><strong>
                                <i class="fas fa-coins"></i> المبلغ (ج.م)
                            </strong></label>
                            <input type="number" name="amount" class="form-control @error('amount') is-invalid @enderror"
                                step="0.01" value="{{ old('amount', $expense->amount) }}" required>
                            @error('amount')
                                <div class="invalid-feedback">{{ $message }}</div>
                            @enderror
                            <small class="text-muted">المبلغ الأصلي: <strong>{{ number_format($expense->amount, 2) }} ج.م</strong></small>
                        </div>

                        <!-- Description -->
                        <div class="mb-3">
                            <label class="form-label"><strong>الوصف</strong></label>
                            <textarea name="description" class="form-control @error('description') is-invalid @enderror" rows="3" required>{{ old('description', $expense->description) }}</textarea>
                            @error('description')
                                <div class="invalid-feedback">{{ $message }}</div>
                            @enderror
                        </div>

                        <!-- Line Items (اختياري) -->
                        <div class="mb-3">
                            <div class="d-flex justify-content-between align-items-center mb-2">
                                <label class="form-label mb-0"><strong><i class="fas fa-list-ul"></i> تفاصيل البنود (اختياري)</strong></label>
                                <button type="button" class="btn btn-sm btn-outline-primary" onclick="addLineItem()">
                                    <i class="fas fa-plus"></i> إضافة بند
                                </button>
                            </div>
                            <div id="lineItemsContainer"></div>
                            <input type="hidden" name="line_items" id="lineItemsData">
                            <small class="d-block mt-1" id="line-items-warning" style="color: #f59e0b; display: none;"></small>
                            @if($expense->line_items && is_array($expense->line_items) && isset($expense->line_items['raw_text']))
                                <small class="text-muted d-block mt-1"><i class="fas fa-info-circle"></i> النص الحر الحالي يظهر كأول بند - يمكنك تقسيمه إلى بنود ثم الحفظ.</small>
                            @endif
                        </div>

                        <!-- Location -->
                        <div class="mb-3">
                            <label class="form-label"><strong>الموقع</strong></label>
                            <input type="text" name="location" class="form-control @error('location') is-invalid @enderror"
                                value="{{ old('location', $expense->location) }}">
                            @error('location')
                                <div class="invalid-feedback">{{ $message }}</div>
                            @enderror
                        </div>

                        <!-- Attachment -->
                        <div class="mb-3">
                            <label class="form-label">
                                <strong><i class="fas fa-paperclip"></i> إرفاق ملف (اختياري)</strong>
                            </label>
                            @if($expense->attachment)
                                <div class="alert alert-info mb-2" style="padding: 0.5rem 1rem;">
                                    <i class="fas fa-file-alt"></i> يوجد مرفق حالي:
                                    <strong>{{ basename($expense->attachment) }}</strong>
                                    <small class="text-muted d-block">رفع ملف جديد سيستبدل المرفق الحالي</small>
                                </div>
                                <div class="form-check mb-2">
                                    <input class="form-check-input" type="checkbox"
                                           name="remove_attachment" id="removeAttachmentCheck" value="1">
                                    <label class="form-check-label" for="removeAttachmentCheck">
                                        حذف المرفق الحالي نهائياً (بدون رفع ملف بديل)
                                    </label>
                                </div>
                            @endif
                            <div class="input-group">
                                <input type="file"
                                       name="attachment"
                                       id="attachmentInput"
                                       class="form-control @error('attachment') is-invalid @enderror"
                                       accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                                       onchange="updateFileLabel()">
                                <label class="input-group-text" for="attachmentInput" style="background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%); color: white; border: none;">
                                    <i class="fas fa-upload"></i> اختر ملف
                                </label>
                                @error('attachment')
                                    <div class="invalid-feedback">{{ $message }}</div>
                                @enderror
                            </div>
                            <div id="filePreview" style="display: none; margin-top: 1rem;">
                                <div class="alert alert-success">
                                    <i class="fas fa-file-alt" style="color: #4caf50;"></i>
                                    <span id="fileName" style="margin-right: 0.5rem; font-weight: 600;"></span>
                                    <small class="text-muted d-block" id="fileSize"></small>
                                </div>
                            </div>
                        </div>

                        <div class="d-flex gap-2" style="margin-top: 2rem;">
                            <button type="submit" class="btn btn-success">
                                <i class="fas fa-save"></i> حفظ التعديلات
                            </button>
                            <a href="{{ route('expenses.show', $expense) }}" class="btn btn-secondary">
                                <i class="fas fa-times"></i> إلغاء
                            </a>
                        </div>
                    </form>
                </div>
            </div>
        </div>

        <div class="col-lg-4">
            <div class="card mb-3" style="background: linear-gradient(135deg, rgba(67, 233, 123, 0.1), rgba(56, 249, 215, 0.1)); border: 1px solid rgba(67, 233, 123, 0.3);">
                <div class="card-body">
                    <h6 class="card-title mb-3">
                        <i class="fas fa-info-circle" style="color: #38f9d7;"></i> معلومات المصروف الحالي
                    </h6>
                    <table class="table table-sm table-borderless" style="font-size: 0.9rem;">
                        <tr>
                            <td class="text-muted">المبلغ:</td>
                            <td><strong>{{ number_format($expense->amount, 2) }} ج.م</strong></td>
                        </tr>
                        <tr>
                            <td class="text-muted">التاريخ:</td>
                            <td>{!! dt_span($expense->expense_date, 'date') !!}</td>
                        </tr>
                        <tr>
                            <td class="text-muted">المصدر:</td>
                            <td>{{ $expense->source === 'treasury' ? 'الخزينة' : 'العهدة' }}</td>
                        </tr>
                        {{-- T27: توزيع المصروف على العهدات --}}
                        @if($custodySplit->count() > 1)
                        <tr>
                            <td class="text-muted align-top">التوزيع:</td>
                            <td>
                                @foreach($custodySplit as $splitCustody)
                                    <div>عهدة #{{ $splitCustody->id }}: <strong>{{ number_format((float) $splitCustody->pivot->amount, 2) }} ج.م</strong></div>
                                @endforeach
                            </td>
                        </tr>
                        @endif
                        @if($expense->approval_status === 'approved')
                        <tr>
                            <td class="text-muted">الحالة:</td>
                            <td><span class="badge bg-success">معتمد</span></td>
                        </tr>
                        @endif
                    </table>
                </div>
            </div>

            @if($custodySplit->count() > 1)
            <div class="alert alert-info">
                <i class="fas fa-info-circle"></i>
                <strong>توزيع المبلغ:</strong> هذا المصروف موزَّع على أكثر من عهدة. عند تغيير المبلغ يُعاد توزيعه بنفس قاعدة التسجيل — العهدة المختارة أولاً ثم بقية عهدات المندوب (الأقدم أولاً).
            </div>
            @endif

            @if($expense->isApproved())
            <div class="alert alert-warning">
                <i class="fas fa-exclamation-triangle"></i>
                <strong>تنبيه:</strong> هذا المصروف معتمد. أي تعديل سيغير حالته.
            </div>
            @endif
        </div>
    </div>
</div>

@push('scripts')
<script>
    // Pre-load current expense's hierarchy path for edit mode
    const currentExpenseItemId   = {{ $expense->expense_item_id ?? 'null' }};
    const currentExpenseCatId    = {{ $expense->expense_category_id ?? 'null' }};

    // ──── Line Items Logic ────
    let lineItemCount = 0;

    function addLineItem(description = '', quantity = null, unitPrice = null) {
        lineItemCount++;
        const container = document.getElementById('lineItemsContainer');
        const row = document.createElement('div');
        row.className = 'd-flex gap-2 align-items-center mb-2';
        row.id = `li_${lineItemCount}`;
        row.innerHTML = `
            <input type="text" class="form-control" placeholder="الوصف" data-li="desc" style="flex:3;" value="">
            <input type="number" class="form-control" placeholder="العدد" data-li="qty" min="1" style="flex:1;" oninput="updateLineItemsData()">
            <input type="number" class="form-control" placeholder="سعر الوحدة" data-li="price" min="0" step="0.01" style="flex:1.5;" oninput="updateLineItemsData()">
            <button type="button" class="btn btn-sm btn-outline-danger" onclick="removeLineItem('li_${lineItemCount}')">
                <i class="fas fa-times"></i>
            </button>
        `;
        container.appendChild(row);
        row.querySelector('[data-li="desc"]').value = description;
        if (quantity !== null && quantity !== undefined) row.querySelector('[data-li="qty"]').value = quantity;
        if (unitPrice !== null && unitPrice !== undefined) row.querySelector('[data-li="price"]').value = unitPrice;
        row.querySelectorAll('input[data-li="desc"]').forEach(i => i.addEventListener('input', updateLineItemsData));
        updateLineItemsData();
    }

    function removeLineItem(id) {
        document.getElementById(id)?.remove();
        updateLineItemsData();
    }

    function updateLineItemsData() {
        const rows = document.querySelectorAll('#lineItemsContainer > div');
        const items = [];
        rows.forEach(row => {
            const desc  = row.querySelector('[data-li="desc"]')?.value?.trim();
            const qty   = parseFloat(row.querySelector('[data-li="qty"]')?.value) || null;
            const price = parseFloat(row.querySelector('[data-li="price"]')?.value) || null;
            if (desc) items.push({ description: desc, quantity: qty, unit_price: price });
        });
        document.getElementById('lineItemsData').value = JSON.stringify(items);
        updateLineItemsWarning(items);
    }

    // تحذير غير مانع عند اختلاف مجموع البنود عن المبلغ (لا يمنع الحفظ)
    function updateLineItemsWarning(items) {
        const warningEl = document.getElementById('line-items-warning');
        if (!warningEl) return;
        const amount = parseFloat(document.querySelector('input[name="amount"]')?.value);
        let total = 0, counted = 0;
        (items || []).forEach(it => {
            if (it.quantity !== null && it.unit_price !== null) {
                total += it.quantity * it.unit_price;
                counted++;
            }
        });
        if (counted > 0 && !isNaN(amount) && amount > 0 && Math.round(total * 100) !== Math.round(amount * 100)) {
            warningEl.innerHTML = '<i class="fas fa-exclamation-triangle"></i> مجموع البنود (' + formatMoney(total) + ' ج.م) يختلف عن المبلغ (' + formatMoney(amount) + ' ج.م)';
            warningEl.style.display = 'block';
        } else {
            warningEl.style.display = 'none';
        }
    }

    // تعبئة الصفوف من البيانات الحالية (أو من old عند فشل التحقق)
    (function() {
        @php
            $existingItems = [];
            if (is_array($expense->line_items)) {
                if (isset($expense->line_items['raw_text']) && !empty($expense->line_items['raw_text'])) {
                    // الصيغة القديمة (نص حر من مصروف سريع): أول بند وصف فقط
                    $existingItems = [['description' => $expense->line_items['raw_text'], 'quantity' => null, 'unit_price' => null]];
                } else {
                    foreach ($expense->line_items as $li) {
                        if (is_array($li) && isset($li['description'])) {
                            $existingItems[] = ['description' => $li['description'], 'quantity' => $li['quantity'] ?? null, 'unit_price' => $li['unit_price'] ?? null];
                        }
                    }
                }
            }
        @endphp
        let initialItems = {{ \Illuminate\Support\Js::from(old('line_items') ? json_decode(old('line_items'), true) ?: [] : $existingItems) }};
        initialItems.forEach(it => addLineItem(it.description ?? '', it.quantity ?? null, it.unit_price ?? null));
    })();

    async function catLoadChildren(fromLevel, parentId) {
        const sel2 = document.getElementById('cat_level2');
        const sel3 = document.getElementById('cat_level3');
        const selItem = document.getElementById('cat_item');
        const hiddenCat = document.getElementById('final_category_id');

        // Reset downstream selects
        if (fromLevel <= 1) { resetSelect(sel2, 'م2: اختر القائمة الفرعية'); sel2.disabled = !parentId; }
        if (fromLevel <= 2) { resetSelect(sel3, 'م3: اختر البيان'); sel3.disabled = true; }
        resetSelect(selItem, 'م4: اختر التوجيه النهائي'); selItem.disabled = true;
        hiddenCat.value = '';
        clearDirectionErrors();

        if (!parentId) return;

        const targetSel = fromLevel === 1 ? sel2 : sel3;
        try {
            const res = await fetch(`/api/expense-categories/${parentId}/children`);
            const data = await res.json();

            hiddenCat.value = parentId;

            if (data.length === 0) {
                // فئة طرفية: هي آخر مستوى — تُحمَّل بنودها إن وجدت (T30)
                await loadItemsFor(parentId);
                return;
            }

            data.forEach(cat => {
                const opt = document.createElement('option');
                opt.value = cat.id;
                opt.textContent = cat.name;
                targetSel.appendChild(opt);
            });
            targetSel.disabled = false;

            // T30: لا بنود لفئة لها أبناء — يجب اختيار الابن أولاً
        } catch(e) { console.error(e); }
    }

    async function catSetLevel3(catId) {
        const selItem = document.getElementById('cat_item');
        const hiddenCat = document.getElementById('final_category_id');
        resetSelect(selItem, 'م4: اختر التوجيه النهائي');
        selItem.disabled = true;
        clearDirectionErrors();

        // T30: حين تُفعَّل قائمة المستوى الثالث فهي إلزامية — الفراغ يُحجَب عند الإرسال
        if (!catId) return;

        hiddenCat.value = catId;
        await loadItemsFor(catId);
    }

    async function loadItemsFor(categoryId) {
        const selItem = document.getElementById('cat_item');
        resetSelect(selItem, 'م4: اختر التوجيه النهائي');
        try {
            const res = await fetch(`/api/expense-categories/${categoryId}/items`);
            const items = await res.json();
            items.forEach(item => {
                const opt = document.createElement('option');
                opt.value = item.id;
                opt.textContent = item.name;
                opt.dataset.defaultAmount = item.default_amount || '';
                if (item.id == currentExpenseItemId) opt.selected = true;
                selItem.appendChild(opt);
            });
            selItem.disabled = items.length === 0;
            if (currentExpenseItemId) setDefaultAmount();
        } catch(e) { console.error(e); }
    }

    function resetSelect(sel, placeholder) {
        sel.innerHTML = `<option value="">${placeholder}</option>`;
    }

    function setDefaultAmount() {
        const selItem = document.getElementById('cat_item');
        const opt = selItem.selectedOptions[0];
        const info = document.getElementById('default-amount-info');
        const amountInput = document.querySelector('input[name="amount"]');
        if (opt && opt.value && opt.dataset.defaultAmount) {
            const def = parseFloat(opt.dataset.defaultAmount);
            info.innerHTML = `<i class="fas fa-info-circle"></i> المبلغ الافتراضي: <strong>${formatMoney(def)} ج.م</strong>`;
        } else {
            info.innerHTML = '';
        }
    }

    // ──── T30: منع الإرسال والتوجيه ناقص + رسالة تحت أول مستوى ناقص ────
    const DIRECTION_ERRORS = {
        cat_level1: ['dirErr1', 'اختر المستوى الأول من التوجيه المحاسبي'],
        cat_level2: ['dirErr2', 'اختر المستوى التالي من التوجيه المحاسبي'],
        cat_level3: ['dirErr3', 'اختر المستوى التالي من التوجيه المحاسبي'],
        cat_item:   ['dirErrItem', 'يجب اختيار التوجيه النهائي (المستوى الرابع) لأن هذه الفئة تحتوي على بنود'],
    };

    function clearDirectionErrors() {
        ['dirErr1', 'dirErr2', 'dirErr3', 'dirErrItem'].forEach(id => {
            const el = document.getElementById(id);
            if (el) { el.style.display = 'none'; el.textContent = ''; }
        });
    }

    // المستوى إلزامي متى فُعِّلت قائمته وفيها خيارات (الخيار الوحيد هو العنصر النائب)
    function firstIncompleteDirection() {
        const sel1 = document.getElementById('cat_level1');
        const sel2 = document.getElementById('cat_level2');
        const sel3 = document.getElementById('cat_level3');
        const selItem = document.getElementById('cat_item');
        if (!sel1.value) return 'cat_level1';
        if (!sel2.disabled && sel2.options.length > 1 && !sel2.value) return 'cat_level2';
        if (!sel3.disabled && sel3.options.length > 1 && !sel3.value) return 'cat_level3';
        if (!selItem.disabled && selItem.options.length > 1 && !selItem.value) return 'cat_item';
        return null;
    }

    function toggleExpenseType() {
        const expenseType = document.querySelector('input[name="expense_type"]:checked').value;
        const socialCaseField = document.getElementById('social-case-field');
        const socialCaseSelect = document.getElementById('social_case_select');
        if (expenseType === 'social_case') {
            socialCaseField.style.display = 'block';
            socialCaseSelect.setAttribute('required', 'required');
        } else {
            socialCaseField.style.display = 'none';
            socialCaseSelect.removeAttribute('required');
            socialCaseSelect.value = '';
        }
    }

    function updateFileLabel() {
        const input = document.getElementById('attachmentInput');
        const filePreview = document.getElementById('filePreview');
        const fileName = document.getElementById('fileName');
        const fileSize = document.getElementById('fileSize');
        if (input.files && input.files[0]) {
            const file = input.files[0];
            if (file.size > 2 * 1024 * 1024) {
                alert('حجم الملف يجب أن يكون أقل من 2 ميجابايت');
                input.value = '';
                filePreview.style.display = 'none';
                return;
            }
            fileName.textContent = file.name;
            fileSize.textContent = `الحجم: ${(file.size / (1024*1024)).toFixed(2)} ميجابايت`;
            filePreview.style.display = 'block';
            // ملف جديد يفوز دائماً: إلغاء تحديد "حذف المرفق" عند اختيار ملف بديل
            const removeCheck = document.getElementById('removeAttachmentCheck');
            if (removeCheck && removeCheck.checked) removeCheck.checked = false;
        } else {
            filePreview.style.display = 'none';
        }
    }

    // On page load: restore the current expense's hierarchy
    document.addEventListener('DOMContentLoaded', async function() {
        toggleExpenseType();
        document.querySelector('input[name="amount"]')?.addEventListener('input', updateLineItemsData);

        // Restore whenever a category exists, even if the item is null
        // (category-only expenses and quick expenses converted to a category)
        if (currentExpenseCatId) {
            try {
                // Walk up: get the category chain for currentExpenseCatId
                const res = await fetch(`/api/expense-categories/${currentExpenseCatId}/ancestors`);
                const ancestors = await res.json(); // [level1_id, level2_id, level3_id?]

                const sel1 = document.getElementById('cat_level1');
                const sel2 = document.getElementById('cat_level2');
                const sel3 = document.getElementById('cat_level3');

                if (ancestors[0]) {
                    sel1.value = ancestors[0];
                    await catLoadChildren(1, ancestors[0]);
                }
                if (ancestors[1]) {
                    sel2.value = ancestors[1];
                    await catLoadChildren(2, ancestors[1]);
                }
                if (ancestors[2]) {
                    sel3.value = ancestors[2];
                    await catSetLevel3(ancestors[2]);
                }

                document.getElementById('final_category_id').value = currentExpenseCatId;

                // Select the item only when one exists
                if (currentExpenseItemId) {
                    const selItem = document.getElementById('cat_item');
                    selItem.value = currentExpenseItemId;
                    setDefaultAmount();
                }
            } catch(e) {
                console.error('Could not restore hierarchy', e);
            }
        }
        // If the expense has neither category nor item (a quick expense),
        // the dropdowns stay empty and a choice is required.

        // T30: حجب الحفظ حتى يكتمل التوجيه مع رسالة تحت أول مستوى ناقص
        const form = document.getElementById('expenseForm');
        if (form) {
            form.addEventListener('submit', function(e) {
                clearDirectionErrors();
                const missing = firstIncompleteDirection();
                if (missing) {
                    e.preventDefault();
                    const [errId, msg] = DIRECTION_ERRORS[missing];
                    const errEl = document.getElementById(errId);
                    errEl.textContent = msg;
                    errEl.style.display = 'block';
                    const sel = document.getElementById(missing);
                    sel.classList.add('is-invalid');
                    sel.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    sel.focus({ preventScroll: true });
                }
            });
        }
        ['cat_level1', 'cat_level2', 'cat_level3', 'cat_item'].forEach(id => {
            document.getElementById(id)?.addEventListener('change', function() {
                this.classList.remove('is-invalid');
                clearDirectionErrors();
            });
        });
    });
</script>
@endpush
@endsection
