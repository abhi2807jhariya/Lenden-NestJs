import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.enableCors();
  const port = process.env.PORT || 3000;
  // Bind only to the local loopback interface; do not expose the API on the LAN.
  await app.listen(port, '127.0.0.1');
  console.log(`Lenden API server is running on: http://localhost:${port}`);
}
bootstrap();
