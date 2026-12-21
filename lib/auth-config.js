// Umur token sesi default (tanpa Remember Me) dan bila Remember Me dicentang.
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60; // 8 jam
export const REMEMBER_ME_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 hari

export const authConfig = {
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    // Cookie sesi hidup maksimal 30 hari; umur token per login diatur
    // melalui jwt.encode di lib/auth.js (8 jam, atau 30 hari bila Remember Me).
    maxAge: REMEMBER_ME_SESSION_MAX_AGE_SECONDS,
  },
  providers: [],
  callbacks: {
    async redirect({ url, baseUrl }) {
      // Path relatif harus dikembalikan sebagai URL absolut yang valid karena
      // next-auth/react mem-parsing `data.url` dengan `new URL(data.url)`.
      // Navigasi akhir tetap dilakukan di client memakai path relatif agar
      // origin + port publik (termasuk NAT) tetap terbawa.
      if (url.startsWith("/") && !url.startsWith("//")) {
        try {
          return new URL(url, baseUrl).toString();
        } catch {
          return baseUrl;
        }
      }
      try {
        if (new URL(url).origin === new URL(baseUrl).origin) return url;
      } catch {
        // URL tidak valid; jatuh ke baseUrl.
      }
      return baseUrl;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.email = user.email;
        token.roleId = user.roleId;
        token.roleName = user.roleName;
        token.rememberMe = Boolean(user.rememberMe);
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token) {
        session.user.id = token.id;
        session.user.name = token.name;
        session.user.email = token.email;
        session.user.roleId = token.roleId;
        session.user.roleName = token.roleName;
      }
      if (typeof token?.exp === "number") {
        session.expires = new Date(token.exp * 1000).toISOString();
      }
      return session;
    },
  },
};
