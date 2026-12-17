interface Env {
    GITHUB_TOKEN?: string;
}

// Fixed on purpose: taking the path from the request would let anyone read
// whatever GITHUB_TOKEN can see.
const REPOS_URL = 'https://api.github.com/users/Raul909/repos?sort=pushed&per_page=12&type=owner';

export async function onRequest({ env }: { env: Env }): Promise<Response> {
    const headers: Record<string, string> = {
        'User-Agent': 'rahul-biswas-portfolio',
        Accept: 'application/vnd.github.v3+json',
    };

    try {
        let response = env.GITHUB_TOKEN
            ? await fetch(REPOS_URL, { headers: { ...headers, Authorization: `Bearer ${env.GITHUB_TOKEN}` } })
            : await fetch(REPOS_URL, { headers });
        // The list is public, so an expired token shouldn't empty the page.
        if (response.status === 401) response = await fetch(REPOS_URL, { headers });
        return new Response(await response.text(), {
            status: response.status,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': response.ok ? 'public, max-age=300, s-maxage=300' : 'no-store',
            },
        });
    } catch {
        return new Response(JSON.stringify({ error: 'GitHub API request failed' }), {
            status: 502,
            headers: { 'Content-Type': 'application/json' },
        });
    }
}
