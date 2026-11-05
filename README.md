# Pawavox Camera

The Pawavox camera app and its API. Observers record video, audio or photos. Each file is fingerprinted on the phone, signed with the device's own key, uploaded, transcribed and checked, then shared to the organisations the phone has joined.

- `apps/mobile`: the Expo React Native app
- `apps/api`: the API that stores recordings and sends reports to [Pawavox](https://github.com/Fast-Forward-Ventures/pawavox-open)
- `packages/ui`: shared design tokens

## Run it

```bash
yarn install
cp apps/api/.env.example apps/api/.env
yarn workspace @pawavox/api docker:up
yarn workspace @pawavox/api db:migrate
yarn workspace @pawavox/api dev
yarn dev
```

## License

MIT
