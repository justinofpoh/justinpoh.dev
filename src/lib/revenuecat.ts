// Reads overview metrics for a RevenueCat project at build time (RevenueCat API v2,
// GET /projects/{id}/metrics/overview). The page is static, so the numbers are as fresh as the
// last deploy. Any failure returns null and the page leaves the numbers out, so a missing key or a
// RevenueCat outage never breaks the build.
//
// Needs two environment variables (in Vercel: Project Settings → Environment Variables):
//   REVENUECAT_SECRET_KEY  a v2 secret key with the charts_metrics:overview:read permission
//   REVENUECAT_PROJECT_ID  the project id, e.g. proj1ab2c3d4

export type OverviewMetric = {
	id: string;
	name: string;
	description?: string;
	value: number;
	unit?: string;
	period?: string;
	lastUpdated?: Date;
};

const env = (key: string): string | undefined =>
	(typeof process !== 'undefined' ? process.env[key] : undefined) ?? (import.meta.env as Record<string, string | undefined>)[key];

/** Returns the requested metrics by id, or null when the key is missing or the request fails. */
export async function getOverviewMetrics(ids: string[]): Promise<Record<string, OverviewMetric> | null> {
	const key = env('REVENUECAT_SECRET_KEY');
	const project = env('REVENUECAT_PROJECT_ID');
	if (!key || !project) {
		console.warn('[revenuecat] REVENUECAT_SECRET_KEY or REVENUECAT_PROJECT_ID is not set; leaving the metrics out.');
		return null;
	}

	try {
		const res = await fetch(`https://api.revenuecat.com/v2/projects/${encodeURIComponent(project)}/metrics/overview`, {
			headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
			signal: AbortSignal.timeout(8000),
		});
		if (!res.ok) {
			console.warn(`[revenuecat] overview request failed: ${res.status} ${res.statusText}`);
			return null;
		}
		const body = (await res.json()) as { metrics?: Array<Record<string, unknown>> };
		const out: Record<string, OverviewMetric> = {};
		for (const id of ids) {
			const m = body.metrics?.find((x) => x.id === id);
			if (!m || typeof m.value !== 'number') {
				console.warn(`[revenuecat] metric "${id}" is not in the overview response.`);
				return null;
			}
			const iso = typeof m.last_updated_at_iso8601 === 'string' ? m.last_updated_at_iso8601 : undefined;
			out[id] = {
				id,
				name: String(m.name ?? id),
				description: typeof m.description === 'string' ? m.description : undefined,
				value: m.value,
				unit: typeof m.unit === 'string' ? m.unit : undefined,
				period: typeof m.period === 'string' ? m.period : undefined,
				lastUpdated: iso ? new Date(iso) : undefined,
			};
		}
		return out;
	} catch (err) {
		console.warn('[revenuecat] overview request errored:', err);
		return null;
	}
}
