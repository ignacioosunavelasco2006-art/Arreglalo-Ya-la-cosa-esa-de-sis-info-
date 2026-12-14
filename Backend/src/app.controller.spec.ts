import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { DataSource } from 'typeorm';

describe('AppController', () => {
  let appController: AppController;
  let dataSource: DataSource;

  beforeEach(async () => {
    const mockDataSource = {
      query: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
      options: {
        database: 'test_database',
      },
    };

    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: DataSource,
          useValue: mockDataSource,
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
    dataSource = app.get<DataSource>(DataSource);
  });

  describe('checkDatabase', () => {
    it('debería devolver el estado de conexión exitoso', async () => {
      const resultado = await appController.checkDatabase();

      expect(resultado).toEqual({
        mensaje: 'Conexión con PostgreSQL exitosa',
        baseDatos: 'test_database',
        estado: 'conectado',
      });

      expect(dataSource.query).toHaveBeenCalledWith('SELECT 1');
    });

    it('debería ejecutar la consulta a la base de datos', async () => {
      await appController.checkDatabase();

      expect(dataSource.query).toHaveBeenCalledTimes(1);
    });
  });
});
