import { LoginForm } from './login-form';

export const metadata = { title: 'Sign in' };

export default function LoginPage() {
    return (
        <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
            <section className="flex flex-col justify-between bg-navy px-6 py-8 text-white sm:px-12 sm:py-12">
                <img src="/icons/icon-192.png" alt="Marlius Holdings Ltd" width="96" height="96" className="size-20 sm:size-24" />
                <div className="py-6 lg:py-0">
                    <p className="max-w-[12ch] font-display text-4xl leading-none font-bold sm:text-6xl">SACCO management system</p>
                    <p className="mt-5 w-fit border-b-4 border-double border-ochre pb-2 text-white/85">Building Community Wealth Together</p>
                </div>
                <p className="hidden text-sm text-white/75 lg:block">Authorised SACCO staff only</p>
            </section>
            <section className="grid items-center px-6 py-10 sm:px-12">
                <LoginForm />
            </section>
        </main>
    );
}
