<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The Blade pages can be installed as an app: the manifest, its icons and the pages that link it. */
final class InstallableAppTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_manifest_carries_the_organisation_name_and_allows_both_orientations(): void
    {
        Setting::set('organization_name', 'جمعية الاختبار');

        $response = $this->get('/manifest.webmanifest');

        $response->assertOk()
            ->assertHeader('Content-Type', 'application/manifest+json')
            ->assertJson(['name' => 'جمعية الاختبار', 'display' => 'standalone', 'orientation' => 'any', 'scope' => '/']);
        $this->assertSame([], $response->headers->getCookies(), 'the manifest must not open a session');
    }

    public function test_every_file_the_installation_needs_exists(): void
    {
        foreach ($this->get('/manifest.webmanifest')->json('icons') as $icon) {
            // the build copies frontend/public to public/app
            $this->assertStringStartsWith('/app/icons/', $icon['src']);
            $this->assertFileExists(base_path('frontend/public/' . substr($icon['src'], strlen('/app/'))));
        }
        $this->assertFileExists(public_path('sw.js'));
        $this->assertFileExists(public_path('pwa/offline.html'));
    }

    public function test_the_public_pages_link_the_manifest_and_do_not_block_landscape(): void
    {
        foreach (['/', '/login'] as $page) {
            $this->get($page)->assertOk()
                ->assertSee('rel="manifest"', false)
                ->assertSee('href="/app/assets/brand/favicon.svg', false)
                ->assertDontSee('orientation-lock', false);
        }
    }
}
