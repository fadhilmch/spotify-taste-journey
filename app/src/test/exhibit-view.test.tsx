import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Exhibit } from '../exhibit/Exhibit';

const file = (name: string) => readFileSync(`${process.cwd()}/public/exhibit/${name}`);
const serve = (url: string) => Promise.resolve(new Response(new Uint8Array(file(url.split('/').pop()!))));

describe('Exhibit', () => {
  it('tells the story without a canvas, and opens the tool', async () => {
    vi.stubGlobal('fetch', vi.fn(serve));
    const onOpenTool = vi.fn();
    render(<Exhibit onOpenTool={onOpenTool} />);
    expect(await screen.findByRole('heading', { name: /plays, one dot each/ })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /my biggest month/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try it with your own Spotify data' }));
    expect(onOpenTool).toHaveBeenCalledOnce();
  });

  it('says when the plays do not load, and tries again', async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response('', { status: 500 })) as Promise<Response>);
    vi.stubGlobal('fetch', fetch);
    render(<Exhibit onOpenTool={() => {}} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('did not load');
    fetch.mockImplementation(((url: string) => serve(url)) as never);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: /my biggest month/ })).toBeInTheDocument();
  });

  it('finds an artist from the keyboard', async () => {
    vi.stubGlobal('fetch', vi.fn(serve));
    render(<Exhibit onOpenTool={() => {}} />);
    const box = await screen.findByRole('combobox');
    const [top] = (JSON.parse(file('meta.json').toString()) as { artists: string[] }).artists;
    await userEvent.type(box, `${top.toLowerCase()}{Enter}`);
    expect(box).toHaveValue(top);
    expect(box.parentElement).toHaveTextContent(/plays/);
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(box).toHaveValue('');
  });
});
