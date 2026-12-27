<template>
  <v-footer class="app-footer">
    <div class="footer-content">
      <nav>
        <ul>
          <li>
            <a href="https://www.syncoop.org">Syncoop</a>
          </li>
          <li>
            <router-link to="/legal">
              {{ $t('menu.legalnotice') }}
            </router-link>
          </li>
          <li v-if="envconfig.VITE_LEGAL_SERVICE">
            <router-link to="/processing">
              {{ $t('menu.processing') }}
            </router-link>
          </li>
          <li v-if="envconfig.VITE_LEGAL_SERVICE">
            <router-link to="/terms">
              {{ $t('menu.terms') }}
            </router-link>
          </li>
          <li v-if="envconfig.VITE_LEGAL_SERVICE">
            <router-link to="/privacy">
              {{ $t('menu.privacy') }}
            </router-link>
          </li>
          <li>
            <router-link to="/trademark">
              {{ $t('menu.trademark') }}
            </router-link>
          </li>
          <li>
            <router-link to="/license">
              {{ $t('menu.license') }}
            </router-link>
          </li>
          <li>
            <router-link to="/about">
              {{ $t('menu.about') }}
            </router-link>
          </li>
          <li>
            <a href="https://github.com/syncoop">
              {{ $t('menu.sourcecode') }}
            </a>
          </li>
        </ul>
      </nav>
      <div>
        &copy; 2026-{{ new Date().getFullYear() }}
        <a href="https://www.syncoop.org" target="_blank">Syncoop</a>
      </div>
    </div>
  </v-footer>
</template>
