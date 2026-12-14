import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5"><Logo /></header>
      <main className="article mx-auto max-w-3xl px-5 pb-20">
        <h1 className="font-display text-4xl font-medium text-ink">Privacy</h1>
        <p>PageForge is made by {site.by}. This page explains what it stores and why. Last updated 15 December 2026.</p>
        <h2>Google account and Search Console</h2>
        <p>When you sign in with Google, PageForge receives your name, email address and profile picture, and read-only access to Google Search Console (scope <code>webmasters.readonly</code>). PageForge can&apos;t change anything in Search Console. The access token is kept encrypted (AES-GCM) so the app can read your data when you open it.</p>
        <p>Search Console data is read by your browser when you use the app. Only the clicks, impressions and position of pages you published through PageForge are stored, to show you how they perform.</p>
        <p>PageForge&apos;s use of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements. The data is used only to show you how your pages perform, is never sold, never used for advertising and never used to train AI models.</p>
        <h2>Your AI key</h2>
        <p>Your Google Gemini key is saved only in your own browser (localStorage). Your browser sends it straight to Google when you build AI-written pages. It is never sent to PageForge&apos;s server. Google&apos;s terms apply to what you send to Gemini.</p>
        <h2>WordPress</h2>
        <p>If you connect WordPress, your site address, username and application password are stored, the password encrypted. They are used only to publish the pages you approve. You can disconnect in Settings, or revoke the application password in WordPress.</p>
        <h2>Projects and pages</h2>
        <p>Your templates, data tables and generated pages are stored so you can edit, approve and publish them. Deleting a project deletes its table and pages.</p>
        <h2>Deleting your data</h2>
        <p>Email <a href={`mailto:${site.email}`}>{site.email}</a> and everything is deleted within 7 days. You can also remove PageForge&apos;s access at <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.</p>
        <p><Link href="/">← Back to PageForge</Link></p>
      </main>
    </div>
  );
}
