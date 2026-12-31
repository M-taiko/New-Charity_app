<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>{{ \App\Models\Setting::get('organization_name', 'جمعية أبي ذر الغفاري') }}</title>
    @include('partials.pwa-head')

    <!-- Bootstrap 5 RTL -->
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.rtl.min.css" rel="stylesheet">

    <!-- Font Awesome -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">

    <!-- DataTables -->
    <link href="https://cdn.datatables.net/1.13.6/css/dataTables.bootstrap5.min.css" rel="stylesheet">

    <!-- AOS Animation -->
    <link href="https://unpkg.com/aos@2.3.1/dist/aos.css" rel="stylesheet">

    <!-- Google Fonts -->
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700&display=swap" rel="stylesheet">

    <style>
        * {
            font-family: 'Cairo', sans-serif;
        }

        :root {
            --primary: #6366f1;
            --primary-dark: #4f46e5;
            --primary-light: #e0e7ff;
            --secondary: #8b5cf6;
            --success: #10b981;
            --danger: #ef4444;
            --warning: #f59e0b;
            --info: #06b6d4;
            --dark: #1f2937;
            --light: #f9fafb;
            --border: #e5e7eb;
            --text: #374151;
            --navbar-h: 81px;
            --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.05);
            --shadow-md: 0 4px 6px rgba(0, 0, 0, 0.1);
            --shadow-lg: 0 10px 25px rgba(0, 0, 0, 0.15);
        }

        body {
            background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
            color: var(--text);
            min-height: 100vh;
            overflow-x: hidden;
        }

        /* Navbar Styles */
        .navbar {
            background: linear-gradient(135deg, var(--dark) 0%, var(--primary-dark) 100%);
            box-shadow: var(--shadow-lg);
            padding: 1rem 0;
            border-bottom: 3px solid var(--primary);
            z-index: 101;
        }

        .navbar-brand {
            font-weight: 700;
            font-size: 1.5rem;
            color: white !important;
            letter-spacing: 0.5px;
        }

        .navbar-brand i {
            margin-left: 0.5rem;
            color: var(--primary-light);
        }

        /* Sidebar Styles */
        .sidebar {
            background: linear-gradient(180deg, var(--dark) 0%, #374151 100%);
            padding: 2rem 0;
            position: fixed;
            width: 280px;
            right: 0;
            top: var(--navbar-h);
            bottom: 0;
            z-index: 100;
            box-shadow: var(--shadow-lg);
            transition: all 0.3s ease;
            overflow-y: auto;
        }

        .sidebar-nav {
            list-style: none;
            padding: 1rem 0;
        }

        .sidebar-nav li {
            margin: 0.5rem 0;
        }

        .sidebar-nav a {
            display: flex;
            align-items: center;
            padding: 0.75rem 1.5rem;
            color: #d1d5db;
            text-decoration: none;
            transition: all 0.3s ease;
            border-right: 4px solid transparent;
        }

        .sidebar-nav a i {
            width: 24px;
            margin-left: 0.75rem;
            font-size: 1.1rem;
        }

        .sidebar-nav a:hover,
        .sidebar-nav a.active {
            background-color: rgba(99, 102, 241, 0.1);
            color: var(--primary-light);
            border-right-color: var(--primary);
            padding-right: calc(1.5rem - 4px);
            padding-left: 1.75rem;
        }

        /* Main Content */
        .main-content {
            margin-right: 280px;
            margin-top: var(--navbar-h);
            padding: 2rem;
            min-height: 100vh;
        }

        /* Notification Bell */
        .notification-bell {
            position: relative;
            cursor: pointer;
        }

        .notification-bell i {
            font-size: 1.5rem;
            color: white;
            transition: all 0.3s ease;
        }

        .notification-badge {
            position: absolute;
            top: -8px;
            left: -8px;
            background: var(--danger);
            color: white;
            border-radius: 50%;
            width: 24px;
            height: 24px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 0.75rem;
            font-weight: 700;
            animation: pulse 2s infinite;
        }

        @keyframes pulse {
            0%, 100% {
                transform: scale(1);
            }
            50% {
                transform: scale(1.1);
            }
        }

        .notification-dropdown {
            position: absolute;
            top: 70px;
            left: 0;
            width: 400px;
            background: white;
            border-radius: 12px;
            box-shadow: var(--shadow-lg);
            max-height: 500px;
            overflow-y: auto;
            z-index: 1000;
            display: none;
        }

        .notification-dropdown.show {
            display: block;
        }

        .notification-item {
            padding: 1rem;
            border-bottom: 1px solid var(--border);
            cursor: pointer;
            transition: all 0.3s ease;
        }

        .notification-item:hover {
            background-color: var(--light);
        }

        .notification-item.unread {
            background: linear-gradient(135deg, rgba(99, 102, 241, 0.08) 0%, rgba(99, 102, 241, 0.04) 100%);
            border-right: 4px solid var(--primary);
        }

        .notification-item.unread .notification-item-title {
            color: var(--primary);
        }

        .notification-item.unread::before {
            content: '';
            display: inline-block;
            width: 8px;
            height: 8px;
            background: var(--primary);
            border-radius: 50%;
            position: absolute;
            left: 12px;
            top: 50%;
            transform: translateY(-50%);
        }

        .notification-item {
            position: relative;
        }

        .notification-item-title {
            font-weight: 600;
            color: var(--dark);
            margin-bottom: 0.25rem;
        }

        .notification-item-text {
            font-size: 0.875rem;
            color: #6b7280;
            margin-bottom: 0.5rem;
        }

        .notification-item-time {
            font-size: 0.75rem;
            color: #9ca3af;
        }

        .notification-bell.has-unread i {
            color: #fbbf24;
            filter: drop-shadow(0 0 6px rgba(251, 191, 36, 0.7));
        }

        /* Cards */
        .card {
            border: none;
            border-radius: 12px;
            box-shadow: var(--shadow-md);
            transition: all 0.3s ease;
            border-top: 4px solid var(--primary);
        }

        .card:hover {
            transform: translateY(-5px);
            box-shadow: var(--shadow-lg);
        }

        .card-header {
            background: linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%);
            color: white;
            border-radius: 12px 12px 0 0 !important;
            border: none;
        }

        .card-header h5 {
            margin: 0;
            font-weight: 600;
        }

        /* Stat Cards */
        .stat-card {
            background: white;
            padding: 2rem;
            border-radius: 12px;
            box-shadow: var(--shadow-md);
            text-align: center;
            transition: all 0.3s ease;
            border-top: 4px solid var(--primary);
        }

        .stat-card:hover {
            transform: translateY(-5px);
            box-shadow: var(--shadow-lg);
        }

        .stat-card.success {
            border-top-color: var(--success);
        }

        .stat-card.danger {
            border-top-color: var(--danger);
        }

        .stat-card.warning {
            border-top-color: var(--warning);
        }

        .stat-card.info {
            border-top-color: var(--info);
        }

        .stat-number {
            font-size: 2.5rem;
            font-weight: 700;
            color: var(--primary);
            margin: 1rem 0;
        }

        .stat-label {
            color: #6b7280;
            font-size: 0.95rem;
            font-weight: 500;
        }

        .stat-icon {
            font-size: 2.5rem;
            margin-bottom: 1rem;
            opacity: 0.1;
        }

        /* Buttons */
        .btn {
            border-radius: 8px;
            font-weight: 600;
            padding: 0.65rem 1.5rem;
            transition: all 0.3s ease;
            border: none;
        }

        .btn-primary {
            background: linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%);
            color: white;
        }

        .btn-primary:hover {
            transform: translateY(-2px);
            box-shadow: var(--shadow-md);
            color: white;
        }

        .btn-secondary {
            background-color: #e5e7eb;
            color: var(--dark);
        }

        .btn-secondary:hover {
            background-color: #d1d5db;
            color: var(--dark);
        }

        /* Chrome in Arabic draws the letters of an empty date box backwards
           (its "يوم/شهر/سنة"): each part is isolated, and the parts keep their
           order. Dates only: a time would be shown with its minutes first. */
        input[type="date"]::-webkit-datetime-edit-day-field,
        input[type="date"]::-webkit-datetime-edit-month-field,
        input[type="date"]::-webkit-datetime-edit-year-field {
            unicode-bidi: isolate !important;
        }

        input[type="date"]::-webkit-datetime-edit-fields-wrapper {
            direction: ltr;
            unicode-bidi: isolate;
        }

        /* Tables */
        .table {
            background: white;
            border-radius: 12px;
            overflow: hidden;
        }

        .table thead th {
            background: linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%);
            color: white;
            border: none;
            font-weight: 600;
            padding: 1rem;
        }

        .table tbody tr {
            transition: all 0.3s ease;
            border-bottom: 1px solid var(--border);
        }

        .table tbody tr:hover {
            background-color: var(--light);
        }

        .table td {
            padding: 1rem;
            vertical-align: middle;
        }

        /* Modal */
        .modal-content {
            border: none;
            border-radius: 12px;
            box-shadow: var(--shadow-lg);
        }

        .modal-header {
            background: linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%);
            color: white;
            border: none;
            border-radius: 12px 12px 0 0;
        }

        .modal-header .btn-close {
            filter: brightness(0) invert(1);
        }

        /* Badges */
        .badge {
            padding: 0.65rem 1rem;
            border-radius: 8px;
            font-weight: 600;
            font-size: 0.85rem;
        }

        /* منع التفاف الأزرار والشارات التي تجمع أيقونة ونص على سطرين (T18) */
        .btn,
        .badge,
        .btn-nowrap,
        .badge-nowrap {
            white-space: nowrap;
        }

        table .btn,
        table .badge,
        .btn-nowrap,
        .badge-nowrap {
            display: inline-flex;
            align-items: center;
            gap: 0.25rem;
        }

        .badge.bg-success {
            background-color: #d1fae5 !important;
            color: #065f46;
        }

        .badge.bg-danger {
            background-color: #fee2e2 !important;
            color: #7f1d1d;
        }

        .badge.bg-warning {
            background-color: #fef3c7 !important;
            color: #78350f;
        }

        .badge.bg-info {
            background-color: #cffafe !important;
            color: #164e63;
        }

        /* Toast */
        .toast {
            border: none;
            border-radius: 12px;
            box-shadow: var(--shadow-lg);
            border-right: 4px solid var(--primary);
        }

        .toast-header {
            background: white;
            border: none;
            border-bottom: 1px solid var(--border);
        }

        .toast-body {
            padding: 1rem;
        }

        /* Responsive: below 992px (phones both ways round, upright tablets) the
           sidebar is a drawer over the page, opened from the navbar's button */
        .navbar > .container-fluid {
            flex-wrap: nowrap;
            gap: 0.75rem;
        }

        .navbar-brand {
            min-width: 0;
            margin: 0;
        }

        .navbar-brand > span {
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .sidebar-backdrop {
            display: none;
        }

        @media (max-width: 991.98px) {
            :root {
                --navbar-h: 72px;
            }

            .navbar {
                padding: 0.75rem 0;
            }

            .navbar > .container-fluid {
                padding-left: 1rem !important;
                padding-right: 1rem !important;
            }

            .navbar-brand {
                font-size: 1.15rem;
            }

            .sidebar {
                width: min(280px, 85vw);
                transform: translateX(100%);
                visibility: hidden;
                transition: transform 0.3s ease, visibility 0.3s;
                z-index: 1000;
            }

            .sidebar.show {
                transform: translateX(0);
                visibility: visible;
            }

            .sidebar.show + .sidebar-backdrop {
                display: block;
                position: fixed;
                inset: var(--navbar-h) 0 0 0;
                background: rgba(0, 0, 0, 0.45);
                z-index: 999;
            }

            .main-content {
                margin-right: 0;
                padding: 1rem;
            }

            .stat-card {
                margin-bottom: 1rem;
            }

            /* a panel under the navbar, inside the screen whatever its size */
            .notification-dropdown {
                position: fixed;
                top: calc(var(--navbar-h) + 0.5rem);
                left: 0.75rem;
                width: min(400px, calc(100vw - 1.5rem));
                max-height: calc(100vh - var(--navbar-h) - 1rem);
                max-height: calc(100dvh - var(--navbar-h) - 1rem);
            }

            .table {
                font-size: 0.9rem;
            }

            .table td {
                padding: 0.75rem;
            }

            /* a title and its buttons share a row while they fit, then wrap */
            .main-content .justify-content-between,
            .main-content [style*="space-between"],
            .main-content .d-flex:has(> .btn),
            .main-content [style*="display: flex"]:has(> .btn),
            .main-content .btn-group:not(table .btn-group) {
                flex-wrap: wrap;
                row-gap: 0.5rem;
            }
        }

        @media (max-width: 575.98px) {
            .stat-number {
                font-size: 1.75rem;
            }

            .card {
                margin-bottom: 1rem;
            }

            .main-content .container-fluid {
                padding-left: 0;
                padding-right: 0;
            }
        }

        /* a phone on its side: height is what is short */
        @media (max-height: 500px) and (orientation: landscape) {
            :root {
                --navbar-h: 58px;
            }

            .navbar {
                padding: 0.3rem 0;
            }

            .sidebar {
                padding: 0.5rem 0;
            }

            .sidebar-nav {
                padding: 0;
            }

            .sidebar-nav li {
                margin: 0.1rem 0;
            }
        }

        /* Animations */
        .fade-in {
            animation: fadeIn 0.5s ease-in;
        }

        @keyframes fadeIn {
            from {
                opacity: 0;
                transform: translateY(20px);
            }
            to {
                opacity: 1;
                transform: translateY(0);
            }
        }

        /* Toggle Button */
        .sidebar-toggle {
            display: none;
            background: white;
            border: none;
            color: var(--dark);
            padding: 0.5rem 1rem;
            border-radius: 8px;
        }

        @media (max-width: 991.98px) {
            .sidebar-toggle {
                display: block;
            }
        }

        /* User Menu */
        .user-menu {
            display: flex;
            align-items: center;
            gap: 1rem;
            cursor: pointer;
        }

        .user-avatar {
            width: 40px;
            height: 40px;
            border-radius: 50%;
            background: linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%);
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-weight: 700;
        }

        .user-info {
            display: flex;
            flex-direction: column;
            align-items: flex-end;
            gap: 0.25rem;
        }

        .user-name {
            color: white;
            font-weight: 600;
            font-size: 0.95rem;
        }

        .user-role {
            color: #d1d5db;
            font-size: 0.8rem;
        }

        /* Empty State */
        .empty-state {
            text-align: center;
            padding: 3rem 1rem;
        }

        .empty-state-icon {
            font-size: 4rem;
            color: #d1d5db;
            margin-bottom: 1rem;
        }

        .empty-state-title {
            font-size: 1.5rem;
            font-weight: 600;
            color: var(--dark);
            margin-bottom: 0.5rem;
        }

        .empty-state-text {
            color: #6b7280;
            font-size: 0.95rem;
        }


         .modal-backdrop {
        display: none !important;
        }

        /* ─── Print Styles ─── */
        @media print {
            .sidebar, .topbar, .notification-bell, .user-menu,
            .btn, button, form, .no-print,
            .alert-dismissible .btn-close,
            nav, .navbar,
            .dataTables_filter, .dataTables_length, .dataTables_paginate,
            .dataTables_info, .dt-buttons, .dt-search, .dt-length,
            .buttons-print { display: none !important; }

            [data-aos] {
                opacity: 1 !important;
                transform: none !important;
                transition: none !important;
                visibility: visible !important;
            }

            .main-content { margin: 0 !important; padding: 0 !important; }
            .container-fluid { padding: 0 !important; }
            body { background: white !important; color: black !important; font-size: 12pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .card { border: 1px solid #ccc !important; box-shadow: none !important; break-inside: avoid; }
            .card-header { background: #f5f5f5 !important; color: black !important; }
            table { font-size: 10pt !important; }
            .badge { border: 1px solid #999 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            h1, h2, h3, h4, h5 { color: black !important; }
            .stat-number, .stat-label { color: black !important; }
            a { color: black !important; text-decoration: none !important; }
            .print-only { display: block !important; }
            @page { margin: 1.5cm; }
        }
        .print-only { display: none; }
        .print-header {
            border-bottom: 2px solid #333;
            padding-bottom: 0.5rem;
            margin-bottom: 1rem;
            text-align: center;
        }
        .print-header h2 { margin: 0; font-size: 16pt; }
        .print-header div { font-size: 10pt; color: #333; }
    </style>
</head>
<body>

    {{-- Print header (visible only when printing) --}}
    @php
        $printTitle = trim($__env->yieldContent('title'));
        $printTitle = $printTitle !== '' ? $printTitle : last(explode('/', request()->path()));
    @endphp
    <div class="print-only print-header">
        <h2>{{ \App\Models\Setting::get('organization_name', 'جمعية أبي ذر الغفاري') }}</h2>
        <div>{{ $printTitle !== '' ? $printTitle . ' — ' : '' }}{!! dt_span(now()) !!} — {{ auth()->user()?->name }}</div>
    </div>

    {{-- Urgent Broadcast Overlay --}}
    @php
        $activeBroadcast = \App\Models\Broadcast::activeNow(auth()->id());
        $dismissedBroadcasts = session('dismissed_broadcasts', []);
        $showBroadcast = $activeBroadcast && !in_array($activeBroadcast->id, $dismissedBroadcasts);
    @endphp
    @if($showBroadcast)
    <div id="broadcastOverlay" style="
        position: fixed; inset: 0; z-index: 99999;
        background: rgba(0,0,0,0.75);
        display: flex; align-items: center; justify-content: center;
        padding: 1rem;
        backdrop-filter: blur(4px);
    ">
        <div style="
            background: white; border-radius: 16px; max-width: 560px; width: 100%;
            box-shadow: 0 25px 50px rgba(0,0,0,0.4);
            border-top: 6px solid {{ $activeBroadcast->level === 'danger' ? '#ef4444' : ($activeBroadcast->level === 'warning' ? '#f59e0b' : '#3b82f6') }};
            animation: broadcastIn 0.4s cubic-bezier(0.34,1.56,0.64,1);
        ">
            <div style="padding: 2rem;">
                <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 1rem;">
                    <div style="
                        width: 48px; height: 48px; border-radius: 50%; flex-shrink: 0;
                        background: {{ $activeBroadcast->level === 'danger' ? '#fee2e2' : ($activeBroadcast->level === 'warning' ? '#fef3c7' : '#dbeafe') }};
                        display: flex; align-items: center; justify-content: center;
                        font-size: 1.5rem;
                        color: {{ $activeBroadcast->level === 'danger' ? '#ef4444' : ($activeBroadcast->level === 'warning' ? '#d97706' : '#3b82f6') }};
                    ">
                        <i class="fas {{ $activeBroadcast->level === 'danger' ? 'fa-exclamation-circle' : ($activeBroadcast->level === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle') }}"></i>
                    </div>
                    <div>
                        <div style="font-size: .75rem; font-weight: 600; text-transform: uppercase; letter-spacing: .05em;
                            color: {{ $activeBroadcast->level === 'danger' ? '#ef4444' : ($activeBroadcast->level === 'warning' ? '#d97706' : '#3b82f6') }};">
                            رسالة عاجلة
                        </div>
                        <h5 style="margin: 0; font-weight: 700;">{{ $activeBroadcast->title }}</h5>
                    </div>
                </div>
                <p style="font-size: .95rem; line-height: 1.7; color: #374151; margin-bottom: 1.5rem; white-space: pre-line;">{{ $activeBroadcast->message }}</p>
                <div style="display: flex; justify-content: space-between; align-items: center; font-size: .8rem; color: #9ca3af;">
                    <span><i class="fas fa-user"></i> {{ $activeBroadcast->creator->name }}</span>
                    <span><i class="fas fa-clock"></i> {!! rel_time_span($activeBroadcast->created_at) !!}</span>
                </div>
            </div>
            <div style="padding: 1rem 2rem 1.5rem; border-top: 1px solid #f3f4f6; display: flex; gap: .75rem;">
                <button onclick="dismissBroadcast()" class="btn btn-primary" style="flex: 1;">
                    <i class="fas fa-check"></i> فهمت — إغلاق
                </button>
                @can('manage_settings')
                <form action="{{ route('broadcasts.deactivate', $activeBroadcast) }}" method="POST">
                    @csrf
                    <button type="submit" class="btn btn-outline-danger">
                        <i class="fas fa-stop"></i> إيقاف للجميع
                    </button>
                </form>
                @endcan
            </div>
        </div>
    </div>
    <style>
        @keyframes broadcastIn {
            from { transform: scale(0.8) translateY(-30px); opacity: 0; }
            to   { transform: scale(1) translateY(0); opacity: 1; }
        }
    </style>
    @endif

    <!-- Navbar -->
    <nav class="navbar navbar-expand-lg navbar-dark fixed-top">
        <div class="container-fluid px-4">
            <!-- Sidebar Toggle -->
            <button class="navbar-toggler sidebar-toggle" type="button" onclick="toggleSidebar()" aria-label="القائمة" aria-controls="sidebar" aria-expanded="false">
                <i class="fas fa-bars"></i>
            </button>

            <!-- Brand -->
            <a class="navbar-brand" href="{{ route('dashboard') }}" style="display: flex; align-items: center; gap: 0.75rem;">
                @php
                    $logo = \App\Models\Setting::get('organization_logo');
                    $orgName = \App\Models\Setting::get('organization_name', 'جمعية أبي ذر الغفاري');
                @endphp

                @if($logo)
                    <img src="{{ '/storage/app/public/' . $logo }}" alt="{{ $orgName }}" style="max-height: 40px; object-fit: contain;">
                @else
                    <i class="fas fa-hand-holding-heart"></i>
                @endif
                <span>{{ $orgName }}</span>
            </a>

            <!-- Right Side Items -->
            <div class="ms-auto d-flex align-items-center gap-3">
                <!-- Notifications -->
                @php
                    $unreadCount = \App\Models\Notification::where('user_id', auth()->id())
                        ->where('is_read', false)->count();
                @endphp
                <div class="notification-bell {{ $unreadCount > 0 ? 'has-unread' : '' }}" onclick="toggleNotifications()">
                    <i class="fas fa-bell"></i>
                    @if($unreadCount > 0)
                        <span class="notification-badge">{{ $unreadCount }}</span>
                    @endif

                    <!-- Notification Dropdown -->
                    <div class="notification-dropdown" id="notificationDropdown">
                        <div style="padding: 1rem; border-bottom: 1px solid var(--border);">
                            <h6 style="margin: 0;">الإخطارات</h6>
                        </div>

                        @php
                            $notifications = \App\Models\Notification::where('user_id', auth()->id())
                                ->latest()
                                ->limit(10)
                                ->get();
                        @endphp

                        @forelse($notifications as $notification)
                            <form action="{{ route('notifications.read', $notification->id) }}" method="POST" style="margin: 0;">
                                @csrf
                                <button type="submit" class="notification-item {{ !$notification->is_read ? 'unread' : '' }}" style="width: 100%; text-align: right; border: none; background: none; padding: 1rem; cursor: pointer; transition: all 0.3s ease; display: block;">
                                    <div class="notification-item-title">{{ $notification->title }}</div>
                                    <div class="notification-item-text">{{ $notification->message }}</div>
                                    <div class="notification-item-time">
                                        <i class="fas fa-clock"></i>
                                        {!! rel_time_span($notification->created_at) !!}
                                    </div>
                                </button>
                            </form>
                        @empty
                            <div style="padding: 2rem; text-align: center; color: #6b7280;">
                                <i class="fas fa-inbox" style="font-size: 2rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                                <p style="margin: 0;">لا توجد إخطارات</p>
                            </div>
                        @endforelse
                        <div style="padding:.75rem 1rem;border-top:1px solid var(--border);text-align:center;">
                            <a href="{{ route('notifications.index') }}" style="font-size:.82rem;color:#6366f1;text-decoration:none;font-weight:600;">
                                <i class="fas fa-list"></i> عرض كل الإشعارات
                            </a>
                        </div>
                    </div>
                </div>

                <!-- User Menu -->
                <div class="user-menu dropdown">
                    <div class="d-flex align-items-center gap-2" data-bs-toggle="dropdown" style="cursor: pointer;">
                        <div class="user-avatar" style="width: 45px; height: 45px; display: flex; align-items: center; justify-content: center; overflow: hidden;">
                            @if(auth()->user()->profile_picture)
                                <img src="{{ '/storage/app/public/' . auth()->user()->profile_picture }}" alt="{{ auth()->user()->name }}" style="width: 100%; height: 100%; object-fit: cover;">
                            @else
                                <span style="font-size: 1.5rem;">{{ mb_strtoupper(mb_substr(auth()->user()->name, 0, 1)) }}</span>
                            @endif
                        </div>
                        <div class="user-info d-none d-lg-flex">
                            <div class="user-name">{{ auth()->user()->name }}</div>
                            <div class="user-role">{{ auth()->user()->getRoleNames()->first() ?? 'مستخدم' }}</div>
                        </div>
                        <i class="fas fa-chevron-down" style="color: white; font-size: 0.8rem;"></i>
                    </div>

                    <ul class="dropdown-menu dropdown-menu-end" style="border-radius: 12px; border: none; box-shadow: var(--shadow-lg);">
                        <li><a class="dropdown-item" href="{{ route('profile.edit') }}"><i class="fas fa-user-circle"></i> الملف الشخصي</a></li>
                        <li><a class="dropdown-item" href="{{ route('settings.index') }}"><i class="fas fa-cog"></i> الإعدادات</a></li>
                        <li><button type="button" class="dropdown-item" data-pwa-install hidden><i class="fas fa-download"></i> تثبيت التطبيق</button></li>
                        <li><hr class="dropdown-divider"></li>
                        <li>
                            <form action="{{ route('logout') }}" method="POST" style="display: inline;">
                                @csrf
                                <button type="submit" class="dropdown-item" style="cursor: pointer;">
                                    <i class="fas fa-sign-out-alt"></i> تسجيل الخروج
                                </button>
                            </form>
                        </li>
                    </ul>
                </div>
            </div>
        </div>
    </nav>

    <!-- Sidebar -->
    <aside class="sidebar" id="sidebar">
        <div class="p-4">
            <!-- Logo Section -->
            @php
                $logo = \App\Models\Setting::get('organization_logo');
            @endphp

            @if($logo)
                <div style="text-align: center; margin-bottom: 25px; padding-bottom: 20px; border-bottom: 1px solid rgba(255,255,255,0.1);">
                    <img src="{{ '/storage/app/public/' . $logo }}" alt="شعار المؤسسة" style="max-height: 60px; object-fit: contain; filter: brightness(1.2);">
                </div>
            @endif

            <h6 class="text-white-50 mb-4 text-uppercase" style="font-size: 0.85rem; letter-spacing: 1px;">
                <i class="fas fa-compass"></i> القائمة الرئيسية
            </h6>
            <ul class="sidebar-nav">
                <!-- Dashboard -->
                <li>
                    <a href="{{ route('dashboard') }}" class="@if(Route::current()->getName() == 'dashboard') active @endif">
                        <i class="fas fa-chart-line"></i>
                        <span>لوحة التحكم</span>
                    </a>
                </li>

                <!-- Accounting Module -->
                <li style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid rgba(255,255,255,0.1);">
                    <span style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:rgba(255,255,255,.4);padding:0 1rem;display:block;margin-bottom:.5rem;">
                        <i class="fas fa-calculator"></i> الحسابات
                    </span>
                </li>

                @can('manage_treasury')
                <li>
                    <a href="{{ route('treasury.index') }}" class="@if(Route::current()->getName() == 'treasury.index') active @endif">
                        <i class="fas fa-coins"></i>
                        <span>الخزينة</span>
                    </a>
                </li>
                @endcan

                @can('manage_treasury')
                <li>
                    <a href="{{ route('custodies.index') }}" class="@if(Route::current()->getName() == 'custodies.index') active @endif">
                        <i class="fas fa-hand-handshake fa-hand-holding-hand fa"></i>
                        <span>العهد</span>
                    </a>
                </li>
                @endcan

                @can('view_all_records')
                @cannot('manage_treasury')
                <li>
                    <a href="{{ route('accountant.all-custodies') }}" class="@if(Route::current()->getName() == 'accountant.all-custodies') active @endif">
                        <i class="fas fa-hand-holding-usd"></i>
                        <span>العهدات</span>
                    </a>
                </li>
                @endcannot
                @endcan

                @can('approve_custody')
                <li>
                    <a href="{{ route('accountant.all-custodies') }}" class="@if(Route::current()->getName() == 'accountant.all-custodies') active @endif">
                        <i class="fas fa-clipboard-list"></i>
                        <span>متابعة العهدات</span>
                    </a>
                </li>
                @endcan

                @if(auth()->user()->can('approve_custody') || auth()->user()->can('view_all_records'))
                <li>
                    <a href="{{ route('custody-movements.index') }}" class="@if(Route::current()->getName() == 'custody-movements.index') active @endif">
                        <i class="fas fa-exchange-alt"></i>
                        <span>حركات العهد</span>
                    </a>
                </li>
                @endif

                @can('view_all_expenses')
                <li>
                    <a href="{{ route('expenses.index') }}" class="@if(Route::current()->getName() == 'expenses.index') active @endif">
                        <i class="fas fa-receipt"></i>
                        <span>المصروفات</span>
                    </a>
                </li>
                @endcan

                @can('manage_expense_items')
                <li>
                    <a href="{{ route('expense-items.index') }}" class="@if(Route::current()->getName() == 'expense-items.index') active @endif">
                        <i class="fas fa-list"></i>
                        <span>إدارة البنود</span>
                    </a>
                </li>
                @endcan

                {{-- T28: عهداتي متاحة لكل مستخدم (الاستلام الخارجي الذاتي يمنح الجميع عهدات) --}}
                <li>
                    <a href="{{ route('agent.my-custodies') }}" class="@if(Route::current()->getName() == 'agent.my-custodies') active @endif">
                        <i class="fas fa-hand-holding-usd"></i>
                        <span>عهداتي</span>
                    </a>
                </li>

                @role('مندوب')
                <li>
                    <a href="{{ route('expenses.agent') }}" class="@if(Route::current()->getName() == 'expenses.agent') active @endif">
                        <i class="fas fa-wallet"></i>
                        <span>مصروفاتي</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('agent.transactions') }}" class="@if(Route::current()->getName() == 'agent.transactions') active @endif">
                        <i class="fas fa-exchange-alt"></i>
                        <span>حركاتي من الخزينة</span>
                    </a>
                </li>
                @endrole

                <!-- Reports & Analytics Sub-Section Under Accounting (Manager & Accountant Only) -->
                @if(auth()->check() && (auth()->user()->hasRole('مدير') || auth()->user()->hasRole('محاسب')))
                <li style="margin-top:1rem;padding-top:0.5rem;border-top:1px solid rgba(255,255,255,0.05);">
                    <span style="font-size:.65rem;text-transform:uppercase;letter-spacing:.08em;color:rgba(255,255,255,.3);padding:0 1rem;display:block;margin-bottom:.5rem;margin-top:.5rem;">
                        التقارير والإحصائيات
                    </span>
                </li>

                <li>
                    <a href="{{ route('reports.dashboard') }}" class="@if(Route::current()->getName() == 'reports.dashboard') active @endif">
                        <i class="fas fa-chart-bar"></i>
                        <span>التقارير</span>
                    </a>
                </li>

                <li>
                    <a href="{{ route('analytics.researcher') }}" class="@if(Route::current()->getName() == 'analytics.researcher') active @endif">
                        <i class="fas fa-chart-line"></i>
                        <span>إحصائيات الباحثين</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('reports.agents-balance') }}" class="@if(Route::current()->getName() == 'reports.agents-balance') active @endif">
                        <i class="fas fa-wallet"></i>
                        <span>رصيد المندوبين</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('reports.categories-analytics') }}" class="@if(Route::current()->getName() == 'reports.categories-analytics') active @endif">
                        <i class="fas fa-chart-pie"></i>
                        <span>تحليل التوجيهات</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('reports.governorates') }}" class="@if(Route::current()->getName() == 'reports.governorates') active @endif">
                        <i class="fas fa-map-marked-alt"></i>
                        <span>الحالات حسب المحافظة</span>
                    </a>
                </li>
                @endif

                <!-- Social Cases Module -->
                <li style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid rgba(255,255,255,0.1);">
                    <span style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:rgba(255,255,255,.4);padding:0 1rem;display:block;margin-bottom:.5rem;">
                        <i class="fas fa-heart"></i> الحالات الاجتماعية
                    </span>
                </li>

                <li>
                    <a href="{{ route('social_cases.index') }}" class="@if(Route::current()->getName() == 'social_cases.index') active @endif">
                        <i class="fas fa-people-group"></i>
                        <span>الحالات الاجتماعية</span>
                    </a>
                </li>

                @can('create_social_case')
                <li>
                    <a href="{{ route('social_cases.researcher') }}" class="@if(Route::current()->getName() == 'social_cases.researcher') active @endif">
                        <i class="fas fa-file-alt"></i>
                        <span>حالاتي الاجتماعية</span>
                    </a>
                </li>
                @endcan

                <!-- Procurement & Maintenance Module -->
                <li style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid rgba(255,255,255,0.1);">
                    <span style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:rgba(255,255,255,.4);padding:0 1rem;display:block;margin-bottom:.5rem;">
                        <i class="fas fa-tools"></i> المشتريات والصيانة
                    </span>
                </li>

                <li>
                    <a href="{{ route('purchase-requests.index') }}" class="@if(str_starts_with(Route::current()->getName() ?? '', 'purchase-requests')) active @endif">
                        <i class="fas fa-shopping-cart"></i>
                        <span>طلبات الشراء</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('maintenance-requests.index') }}" class="@if(str_starts_with(Route::current()->getName() ?? '', 'maintenance-requests')) active @endif">
                        <i class="fas fa-tools"></i>
                        <span>طلبات الصيانة</span>
                    </a>
                </li>
                @can('manage_treasury')
                <li>
                    <a href="{{ route('suppliers.index') }}" class="@if(Route::current()->getName() == 'suppliers.index') active @endif">
                        <i class="fas fa-truck"></i>
                        <span>الموردون</span>
                    </a>
                </li>
                @endcan

                <!-- Human Resources Module -->
                @if(auth()->check() && (auth()->user()->hasRole('مدير') || auth()->user()->hasRole('محاسب')))
                <li style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid rgba(255,255,255,0.1);">
                    <span style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:rgba(255,255,255,.4);padding:0 1rem;display:block;margin-bottom:.5rem;">
                        <i class="fas fa-building"></i> الموارد البشرية
                    </span>
                </li>

                <li>
                    <a href="{{ route('hr.dashboard') }}" class="@if(str_starts_with(Route::current()->getName() ?? '', 'hr.')) active @endif">
                        <i class="fas fa-users"></i>
                        <span>إدارة الموارد البشرية</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('hr.employees.index') }}" class="@if(Route::current()->getName() == 'hr.employees.index') active @endif">
                        <i class="fas fa-list"></i>
                        <span>الموظفون</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('hr.attendance.index') }}" class="@if(Route::current()->getName() == 'hr.attendance.index') active @endif">
                        <i class="fas fa-calendar-check"></i>
                        <span>الحضور والغياب</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('hr.kpi.index') }}" class="@if(Route::current()->getName() == 'hr.kpi.index') active @endif">
                        <i class="fas fa-chart-line"></i>
                        <span>مؤشرات الأداء</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('hr.salaries.index') }}" class="@if(str_starts_with(Route::current()->getName() ?? '', 'hr.salaries')) active @endif">
                        <i class="fas fa-money-bill-wave"></i>
                        <span>حسابات المرتبات</span>
                    </a>
                </li>
                @endif

                <!-- Common Features -->
                <li style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid rgba(255,255,255,0.1);">
                    <span style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:rgba(255,255,255,.4);padding:0 1rem;display:block;margin-bottom:.5rem;">
                        <i class="fas fa-list-check"></i> أدوات
                    </span>
                </li>

                <li>
                    <a href="{{ route('tasks.index') }}" class="@if(str_starts_with(Route::current()->getName() ?? '', 'tasks')) active @endif">
                        <i class="fas fa-tasks"></i>
                        <span>المهام</span>
                    </a>
                </li>

                <li>
                    <a href="{{ route('chat.index') }}" class="@if(Route::current()->getName() == 'chat.index') active @endif">
                        <i class="fas fa-comments"></i>
                        <span>المحادثة الجماعية</span>
                    </a>
                </li>

                <li>
                    <a href="{{ route('my-activity.index') }}" class="@if(Route::current()->getName() == 'my-activity.index') active @endif">
                        <i class="fas fa-user-clock"></i>
                        <span>سجل نشاطي</span>
                    </a>
                </li>

                @can('view_all_records')
                <li>
                    <a href="{{ route('activity-logs.index') }}" class="@if(Route::current()->getName() == 'activity-logs.index') active @endif">
                        <i class="fas fa-history"></i>
                        <span>سجل النشاط</span>
                    </a>
                </li>
                @endcan

                <!-- Administration Module -->
                @can('manage_users')
                <li style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid rgba(255,255,255,0.1);">
                    <span style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:rgba(255,255,255,.4);padding:0 1rem;display:block;margin-bottom:.5rem;">
                        <i class="fas fa-cog"></i> الإدارة
                    </span>
                </li>

                <li>
                    <a href="{{ route('users.index') }}" class="@if(Route::current()->getName() == 'users.index') active @endif">
                        <i class="fas fa-users"></i>
                        <span>المستخدمون</span>
                    </a>
                </li>
                @endcan

                @can('manage_settings')
                @if(auth()->check() && !auth()->user()->can('manage_users'))
                <li style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid rgba(255,255,255,0.1);">
                    <span style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:rgba(255,255,255,.4);padding:0 1rem;display:block;margin-bottom:.5rem;">
                        <i class="fas fa-cog"></i> الإدارة
                    </span>
                </li>
                @endif

                <li>
                    <a href="{{ route('broadcasts.index') }}" class="@if(Route::current()->getName() == 'broadcasts.index') active @endif">
                        <i class="fas fa-bullhorn"></i>
                        <span>رسائل عاجلة</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('settings.index') }}" class="@if(Route::current()->getName() == 'settings.index') active @endif">
                        <i class="fas fa-sliders"></i>
                        <span>الإعدادات</span>
                    </a>
                </li>
                @endcan
            </ul>
        </div>
    </aside>
    <div class="sidebar-backdrop" onclick="toggleSidebar(false)"></div>

    <!-- Main Content -->
    <div class="main-content">
        <!-- Alerts -->
        @if ($errors->any())
            <div class="alert alert-danger alert-dismissible fade show" role="alert" data-aos="fade-in">
                <div style="display: flex; align-items: center; gap: 1rem;">
                    <i class="fas fa-exclamation-circle" style="font-size: 1.5rem;"></i>
                    <div>
                        <strong>خطأ!</strong>
                        @foreach ($errors->all() as $error)
                            <div>{{ $error }}</div>
                        @endforeach
                    </div>
                </div>
                <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
            </div>
        @endif

        @if (session('success'))
            <div class="alert alert-success alert-dismissible fade show" role="alert" data-aos="fade-in">
                <div style="display: flex; align-items: center; gap: 1rem;">
                    <i class="fas fa-check-circle" style="font-size: 1.5rem;"></i>
                    <div>
                        <strong>نجح!</strong>
                        <div>{{ session('success') }}</div>
                    </div>
                </div>
                <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
            </div>
        @endif

        @if (session('error'))
            <div class="alert alert-danger alert-dismissible fade show" role="alert" data-aos="fade-in">
                <div style="display: flex; align-items: center; gap: 1rem;">
                    <i class="fas fa-times-circle" style="font-size: 1.5rem;"></i>
                    <div>
                        <strong>خطأ!</strong>
                        <div>{{ session('error') }}</div>
                    </div>
                </div>
                <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
            </div>
        @endif

        @if (session('warning'))
            <div class="alert alert-warning alert-dismissible fade show" role="alert" data-aos="fade-in">
                <div style="display: flex; align-items: center; gap: 1rem;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 1.5rem;"></i>
                    <div>
                        <strong>تنبيه!</strong>
                        <div>{{ session('warning') }}</div>
                    </div>
                </div>
                <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
            </div>
        @endif

        @yield('content')
    </div>

    <!-- Scripts -->
    <script src="https://code.jquery.com/jquery-3.7.0.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    <script src="https://cdn.datatables.net/1.13.6/js/jquery.dataTables.min.js"></script>
    <script src="https://cdn.datatables.net/1.13.6/js/dataTables.bootstrap5.min.js"></script>
    <script src="https://unpkg.com/aos@2.3.1/dist/aos.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"></script>

    <script>
        // Initialize AOS
        AOS.init({
            duration: 600,
            once: false,
            mirror: true
        });

        // Toggle Sidebar
        function toggleSidebar(open) {
            const isOpen = document.getElementById('sidebar').classList.toggle('show', open);
            document.querySelector('.sidebar-toggle').setAttribute('aria-expanded', String(isOpen));
        }

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                toggleSidebar(false);
            }
        });

        // Close sidebar on link click
        document.querySelectorAll('.sidebar-nav a').forEach(link => {
            link.addEventListener('click', () => toggleSidebar(false));
        });

        // Shared money formatter: Western digits, comma thousands separator, exactly two decimals
        // (matches the server-side number_format($x, 2) output).
        // Display only: never use it for values sent to the server or for type="number" input values.
        window.formatMoney = function(value) {
            const n = parseFloat(value);
            if (isNaN(n)) return '0.00';
            return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        };

        // Notification Sound - Web Audio API (loud two-note ascending chime)
        let notificationAudioCtx = null;
        function getNotificationAudioCtx() {
            if (!notificationAudioCtx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                notificationAudioCtx = new AC();
            }
            return notificationAudioCtx;
        }

        // Browsers block audio until the user interacts with the page:
        // resume the context on the first click/keypress so the sound is never silently blocked
        ['pointerdown', 'keydown'].forEach(function(evt) {
            document.addEventListener(evt, function() {
                const ctx = getNotificationAudioCtx();
                if (ctx && ctx.state === 'suspended') {
                    ctx.resume();
                }
            }, { passive: true });
        });

        function playNotificationSound() {
            try {
                const ctx = getNotificationAudioCtx();
                if (!ctx) return;
                if (ctx.state === 'suspended') {
                    ctx.resume();
                }
                const t0 = ctx.currentTime;
                // سلسلة إصدار عالية: رفع قوي ← ضاغط ← تعويض ← قاصّ ناعم يمنع أي قطع/تشويه ← الخرج
                // المتوسط يرتفع كثيراً (أعلى صوتاً بوضوح) مع بقاء القمم دون القطع
                const preGain = ctx.createGain();
                preGain.gain.value = 2.0;
                const comp = ctx.createDynamicsCompressor();
                comp.threshold.value = -4;
                comp.knee.value = 6;
                comp.ratio.value = 6;
                comp.attack.value = 0.001;
                comp.release.value = 0.12;
                const makeup = ctx.createGain();
                makeup.gain.value = 1.4;
                const clipper = ctx.createWaveShaper();
                const clipCurve = new Float32Array(1024);
                for (let i = 0; i < 1024; i++) {
                    const x = (i / 1023) * 2 - 1;
                    // 0.98: سقف أقل قليلاً من 1.0 حتى لا يتجاوز الاستيفاء في oversample حد القطع
                    clipCurve[i] = 0.98 * Math.tanh(1.5 * x) / Math.tanh(1.5);
                }
                clipper.curve = clipCurve;
                clipper.oversample = '2x';
                preGain.connect(comp);
                comp.connect(makeup);
                makeup.connect(clipper);
                clipper.connect(ctx.destination);
                playChimeNote(ctx, preGain, t0, 783.99, 0.32);          // G5 - "ding"
                playChimeNote(ctx, preGain, t0 + 0.22, 1174.66, 0.6);   // D6 - higher "dong", total ~0.8s
            } catch(e) {
                console.log('Notification sound not supported');
            }
        }

        function playChimeNote(ctx, destination, startTime, freq, duration) {
            const envelope = ctx.createGain();
            // fast attack (no click) then smooth exponential decay (no distortion)
            envelope.gain.setValueAtTime(0.0001, startTime);
            envelope.gain.exponentialRampToValueAtTime(1.0, startTime + 0.015);
            envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
            envelope.connect(destination);

            // نغمتان أساسيتان متقاربتان قليلاً في الطبقة (unison): صوت أمتلأ وأعلى إحساساً دون رفع القمم
            const carrier = ctx.createGain();
            carrier.gain.value = 0.88;

            const osc = ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            osc.detune.value = -7;
            osc.connect(carrier);

            const osc2 = ctx.createOscillator();
            osc2.type = 'triangle';
            osc2.frequency.value = freq;
            osc2.detune.value = 7;
            osc2.connect(carrier);
            carrier.connect(envelope);

            // octave shimmer + a brief high sparkle: لمعان ووضوح أعلى يُسمع بوضوح حتى على مكبرات ضعيفة
            const shimmer = ctx.createGain();
            shimmer.gain.value = 0.12;
            const shimmerOsc = ctx.createOscillator();
            shimmerOsc.type = 'sine';
            shimmerOsc.frequency.value = freq * 2;
            shimmerOsc.connect(shimmer);
            shimmer.connect(envelope);

            const sparkle = ctx.createGain();
            sparkle.gain.setValueAtTime(0.0, startTime);
            sparkle.gain.linearRampToValueAtTime(0.14, startTime + 0.01);
            sparkle.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.min(duration, 0.12));
            const sparkleOsc = ctx.createOscillator();
            sparkleOsc.type = 'sine';
            sparkleOsc.frequency.value = freq * 4;
            sparkleOsc.connect(sparkle);
            sparkle.connect(envelope);

            const stopAt = startTime + duration + 0.02;
            osc.start(startTime); osc.stop(stopAt);
            osc2.start(startTime); osc2.stop(stopAt);
            shimmerOsc.start(startTime); shimmerOsc.stop(stopAt);
            sparkleOsc.start(startTime); sparkleOsc.stop(stopAt);
        }

        // Notification Polling
        let lastUnreadCount = {{ $unreadCount ?? 0 }};
        setInterval(function() {
            fetch('/api/notifications/poll', {
                headers: { 'X-Requested-With': 'XMLHttpRequest' }
            })
            .then(r => r.json())
            .then(data => {
                if (data.unread_count > lastUnreadCount) {
                    playNotificationSound();
                }
                lastUnreadCount = data.unread_count;

                // Update badge
                const badge = document.querySelector('.notification-badge');
                const bell = document.querySelector('.notification-bell');
                if (badge) {
                    if (data.unread_count > 0) {
                        badge.textContent = data.unread_count;
                        badge.style.display = 'block';
                    } else {
                        badge.style.display = 'none';
                    }
                } else if (data.unread_count > 0) {
                    const newBadge = document.createElement('span');
                    newBadge.className = 'notification-badge';
                    newBadge.textContent = data.unread_count;
                    if (bell) bell.appendChild(newBadge);
                }
            })
            .catch(e => console.log('Poll failed:', e));
        }, 15000);

        // Toggle Notifications
        function toggleNotifications() {
            const dropdown = document.getElementById('notificationDropdown');
            dropdown.classList.toggle('show');

            // Mark as read
            document.querySelectorAll('.notification-item.unread').forEach(item => {
                const title = item.querySelector('.notification-item-title').textContent;
                // Mark notification as read (you can make an AJAX call here)
            });
        }

        // Close notification dropdown when clicking outside
        document.addEventListener('click', function(event) {
            const dropdown = document.getElementById('notificationDropdown');
            const bell = document.querySelector('.notification-bell');
            if (bell && !bell.contains(event.target)) {
                dropdown.classList.remove('show');
            }
        });

        // Dismiss broadcast overlay (session-based)
        function dismissBroadcast() {
            fetch('{{ route("broadcasts.dismiss") }}', {
                method: 'POST',
                headers: {
                    'X-CSRF-TOKEN': '{{ csrf_token() }}',
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                }
            }).then(() => {
                const overlay = document.getElementById('broadcastOverlay');
                if (overlay) {
                    overlay.style.transition = 'opacity 0.3s ease';
                    overlay.style.opacity = '0';
                    setTimeout(() => overlay.remove(), 300);
                }
            });
        }

        // Auto-hide dismissible flash alerts only — static .alert blocks (e.g. data comparison) must stay
        document.querySelectorAll('.alert-dismissible').forEach(alert => {
            setTimeout(() => {
                const bsAlert = new bootstrap.Alert(alert);
                bsAlert.close();
            }, 5000);
        });

        // ──── نماذج المودال عبر AJAX (T25) ────
        // أي <form data-ajax-modal> يُرسل عبر fetch مع Accept: application/json:
        // عند خطأ التحقق تبقى النافذة مفتوحة والقيم كما هي والرسالة العربية تظهر تحت الحقل
        window.submitModalFormAjax = function(form) {
            if (form.dataset.ajaxSubmitting === '1') return;
            form.dataset.ajaxSubmitting = '1';

            clearModalFormErrors(form);
            // فحص خفيف للحقول المطلوبة بنص عربي (التحقق الخادمي هو المرجع)
            var firstBad = markRequiredClientSide(form);
            if (firstBad) {
                form.dataset.ajaxSubmitting = '0';
                firstBad.focus();
                return;
            }

            var submitBtn = form.querySelector('button[type="submit"], button:not([type])');
            var btnHtml = submitBtn ? submitBtn.innerHTML : null;
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> جارٍ الحفظ...';
            }

            fetch(form.action || window.location.href, {
                method: (form.method || 'POST').toUpperCase(),
                body: new FormData(form),
                headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
            }).then(function(res) {
                return res.json().catch(function() { return {}; }).then(function(json) {
                    return { ok: res.ok, status: res.status, json: json };
                });
            }).then(function(r) {
                if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = btnHtml; }
                form.dataset.ajaxSubmitting = '0';

                if (r.ok && r.json.success !== false) {
                    var modalEl = form.closest('.modal');
                    if (modalEl && window.bootstrap) {
                        var inst = bootstrap.Modal.getInstance(modalEl);
                        if (inst) inst.hide();
                    }
                    try { sessionStorage.setItem('t25Flash', r.json.message || 'تم الحفظ بنجاح'); } catch (e) {}
                    window.location.reload();
                    return;
                }

                if (r.status === 422 && r.json.errors) {
                    var first = null;
                    Object.keys(r.json.errors).forEach(function(name) {
                        var field = form.querySelector('[name="' + name + '"]');
                        if (!field) return;
                        field.classList.add('is-invalid');
                        var msg = document.createElement('div');
                        msg.className = 'invalid-feedback ajax-err d-block';
                        msg.textContent = r.json.errors[name][0];
                        field.parentNode.appendChild(msg);
                        if (!first) first = field;
                    });
                    if (first) first.focus();
                    if (r.json.message) showModalFormAlert(form, r.json.message, 'warning');
                } else {
                    showModalFormAlert(form, r.json.message || 'حدث خطأ غير متوقع، حاول مرة أخرى', 'danger');
                }
            }).catch(function() {
                if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = btnHtml; }
                form.dataset.ajaxSubmitting = '0';
                showModalFormAlert(form, 'تعذر الاتصال بالخادم، تحقق من الاتصال وحاول مرة أخرى', 'danger');
            });
        };

        function clearModalFormErrors(form) {
            form.querySelectorAll('.is-invalid').forEach(function(el) { el.classList.remove('is-invalid'); });
            form.querySelectorAll('.invalid-feedback.ajax-err').forEach(function(el) { el.remove(); });
            var alertEl = form.querySelector('.ajax-modal-alert');
            if (alertEl) alertEl.remove();
        }

        function markRequiredClientSide(form) {
            var first = null;
            form.querySelectorAll('[required]').forEach(function(el) {
                if (el.type === 'radio' || el.type === 'checkbox') return;
                if (!(el.value || '').trim()) {
                    el.classList.add('is-invalid');
                    var msg = document.createElement('div');
                    msg.className = 'invalid-feedback ajax-err d-block';
                    msg.textContent = 'هذا الحقل مطلوب';
                    el.parentNode.appendChild(msg);
                    if (!first) first = el;
                }
            });
            return first;
        }

        function showModalFormAlert(form, message, type) {
            var body = form.querySelector('.modal-body');
            var alertEl = document.createElement('div');
            alertEl.className = 'alert alert-' + (type || 'danger') + ' ajax-modal-alert';
            alertEl.innerHTML = '<i class="fas fa-exclamation-circle"></i> ';
            alertEl.appendChild(document.createTextNode(message));
            if (body) body.insertBefore(alertEl, body.firstChild);
            else form.insertBefore(alertEl, form.firstChild);
        }

        // التقاط إرسال أي نموذج يحمل data-ajax-modal (مرحلة الالتقاط قبل أي onsubmit مضمّن)
        document.addEventListener('submit', function(e) {
            var f = e.target;
            if (f && f.matches && f.matches('form[data-ajax-modal]')) {
                e.preventDefault();
                window.submitModalFormAjax(f);
            }
        }, true);

        // عرض رسالة النجاح بعد إعادة تحميل الصفحة
        document.addEventListener('DOMContentLoaded', function() {
            try {
                var msg = sessionStorage.getItem('t25Flash');
                if (msg) {
                    sessionStorage.removeItem('t25Flash');
                    var alertEl = document.createElement('div');
                    alertEl.className = 'alert alert-success alert-dismissible fade show';
                    alertEl.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:2000;min-width:280px;text-align:center';
                    alertEl.innerHTML = '<i class="fas fa-check-circle"></i> ' + msg +
                        '<button type="button" class="btn-close" data-bs-dismiss="alert"></button>';
                    document.body.appendChild(alertEl);
                    setTimeout(function() { alertEl.remove(); }, 5000);
                }
            } catch (e) {}
        });

        // ──── تنسيق التواريخ بالتوقيت المحلي للمستخدم (T20) ────
        // يعرض ISO UTC القادم من الخادم بصيغة YYYY-MM-DD hh:mm AM/PM حسب توقيت المتصفح
        window.formatLocalDateTime = function(iso, mode) {
            const d = new Date(iso);
            if (isNaN(d.getTime())) return iso;
            try {
                const dateStr = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
                if (mode === 'date') return dateStr;
                if (mode === 'time') {
                    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).format(d);
                }
                const timeStr = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).format(d);
                return dateStr + ' ' + timeStr;
            } catch (e) {
                return iso;
            }
        };

        // نسخة معزولة الاتجاه (T29): النص اللاتيني (أرقام + AM/PM) داخل صفحة RTL يعيد المتصفح ترتيبه،
        // فنعرضه داخل عنصر dir="ltr" ليُقرأ دائماً بالترتيب: التاريخ ثم الوقت ثم AM/PM
        window.formatLocalDateTimeHtml = function(iso, mode) {
            return '<span dir="ltr">' + window.formatLocalDateTime(iso, mode) + '</span>';
        };

        // ──── الوقت النسبي بالعربية (T29) ────
        // يحسب من الطابع الزمني UTC في متصفح المستخدم فيحترم توقيت قارئه، لا نص إنجليزي من الخادم
        window.formatRelativeTimeAr = function(iso) {
            const d = new Date(iso);
            if (isNaN(d.getTime())) return iso;
            const diffSeconds = Math.round((d.getTime() - Date.now()) / 1000);
            const abs = Math.abs(diffSeconds);
            try {
                const rtf = new Intl.RelativeTimeFormat('ar-u-nu-latn', { numeric: 'auto' });
                if (abs < 60) return rtf.format(Math.round(diffSeconds), 'second');
                if (abs < 3600) return rtf.format(Math.round(diffSeconds / 60), 'minute');
                if (abs < 86400) return rtf.format(Math.round(diffSeconds / 3600), 'hour');
                if (abs < 2592000) return rtf.format(Math.round(diffSeconds / 86400), 'day');
                if (abs < 31536000) return rtf.format(Math.round(diffSeconds / 2592000), 'month');
                return rtf.format(Math.round(diffSeconds / 31536000), 'year');
            } catch (e) {
                try {
                    const rtf2 = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' });
                    return rtf2.format(Math.round(diffSeconds / 60), 'minute');
                } catch (e2) {
                    return window.formatLocalDateTime(iso);
                }
            }
        };

        function applyLocalDateTimes(root) {
            (root || document).querySelectorAll('[data-utc-datetime]').forEach(el => {
                el.setAttribute('dir', 'ltr');
                el.textContent = window.formatLocalDateTime(el.getAttribute('data-utc-datetime'));
            });
            (root || document).querySelectorAll('[data-utc-date]').forEach(el => {
                el.setAttribute('dir', 'ltr');
                el.textContent = window.formatLocalDateTime(el.getAttribute('data-utc-date'), 'date');
            });
            (root || document).querySelectorAll('[data-utc-time]').forEach(el => {
                el.setAttribute('dir', 'ltr');
                el.textContent = window.formatLocalDateTime(el.getAttribute('data-utc-time'), 'time');
            });
            (root || document).querySelectorAll('.rel-time-ar[data-utc-rel]').forEach(el => {
                el.textContent = window.formatRelativeTimeAr(el.getAttribute('data-utc-rel'));
            });
        }

        document.addEventListener('DOMContentLoaded', function() { applyLocalDateTimes(document); });
    </script>

    @stack('scripts')

</body>
</html>
