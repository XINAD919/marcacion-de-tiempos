BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [dbo].[AttendanceLog] ADD [kioskoId] INT;

-- CreateTable
CREATE TABLE [dbo].[Kiosko] (
    [id] INT NOT NULL IDENTITY(1,1),
    [ip] VARCHAR(45) NOT NULL,
    [numero] INT,
    [sedeId] INT,
    [detectadoEn] DATETIME2 NOT NULL CONSTRAINT [Kiosko_detectadoEn_df] DEFAULT CURRENT_TIMESTAMP,
    [ultimaActividad] DATETIME2 NOT NULL CONSTRAINT [Kiosko_ultimaActividad_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Kiosko_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Kiosko_ip_key] UNIQUE NONCLUSTERED ([ip])
);

-- AddForeignKey
ALTER TABLE [dbo].[AttendanceLog] ADD CONSTRAINT [AttendanceLog_kioskoId_fkey] FOREIGN KEY ([kioskoId]) REFERENCES [dbo].[Kiosko]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Kiosko] ADD CONSTRAINT [Kiosko_sedeId_fkey] FOREIGN KEY ([sedeId]) REFERENCES [dbo].[Sede]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
